import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { mxUtils } from '../../core/mxgraph';
import api from './api';

export function exportCustomComponent(comp) {
    if (!comp || !comp.content) {
        mxUtils.alert('组件内容为空，无法导出');
        return;
    }

    // 1. 构建基础数据
    var exportData = {
        _format: 'rc-scada-custom-component',
        _version: 1,
        name: comp.name || '未命名组件',
        content: comp.content || ''
    };

    // 2. 正则匹配组件 XML 中的所有相对路径资源 (图片、模型)
    // 匹配如: /rcscada/images/..., /app/upload/..., 并且以图片/模型后缀结尾
    var urls = [];
    var regex = /(?:\/[^"';>\s]+?\.(?:png|jpg|jpeg|gif|svg|gltf|glb)(?:\?[^"';>\s]*)?)/ig;
    var match;
    while ((match = regex.exec(exportData.content)) !== null) {
        urls.push(match[0]);
    }
    
    // 去重
    urls = urls.filter(function (item, pos) { return urls.indexOf(item) === pos; });

    var zip = new JSZip();
    var fetchPromises = [];

    // 3. 下载每个资源并添加到 zip
    urls.forEach(function (url) {
        var fixUrl = mxUtils.fixImg ? mxUtils.fixImg(url) : url;
        // zip 内的文件名：去除开头的 / 和查询参数，例如 rcscada/images/1.png
        var filename = url.split('?')[0].substring(1); 
        
        var p = fetch(fixUrl)
            .then(function(res) {
                if (!res.ok) throw new Error('Network response was not ok');
                return res.blob();
            })
            .then(function(blob) {
                zip.file(filename, blob);
                // 将 XML 中的绝对路径替换为 zip 内的相对路径，便于导入时解析
                exportData.content = exportData.content.split(url).join(filename);
            })
            .catch(function(e) {
                console.warn('导出组件警告: 无法下载资源', url, e);
            });
        fetchPromises.push(p);
    });

    // 4. 所有资源下载完成后，打包下载
    Promise.all(fetchPromises).then(function () {
        zip.file('component.json', JSON.stringify(exportData, null, 2));
        zip.generateAsync({ type: 'blob' }).then(function (content) {
            var safeName = (comp.name || 'component').replace(/[\\/:*?"<>|]/g, '_');
            saveAs(content, safeName + '.rar');
        });
    });
}

export function importCustomComponent(file, onProgress, onComplete) {
    if (!file) return;
    
    // 如果是旧版的 txt，直接按纯文本处理
    if (file.name.endsWith('.txt')) {
        var reader = new FileReader();
        reader.onload = function(e) {
            onComplete(null, { name: file.name.replace(/\.txt$/i, ''), content: e.target.result });
        };
        reader.readAsText(file, 'UTF-8');
        return;
    }

    // 否则按 .rccomp (zip) 解析
    JSZip.loadAsync(file).then(function (zip) {
        var jsonFile = zip.file('component.json');
        if (!jsonFile) {
            onComplete(new Error('压缩包内缺少 component.json 配置文件'));
            return;
        }

        jsonFile.async('string').then(function (jsonStr) {
            var compData = null;
            try {
                compData = JSON.parse(jsonStr);
            } catch (e) {
                onComplete(new Error('配置文件格式错误'));
                return;
            }

            var xmlContent = compData.content || '';
            var uploadPromises = [];
            var allFiles = Object.keys(zip.files).filter(function(name) {
                return name !== 'component.json' && !zip.files[name].dir;
            });

            var total = allFiles.length;
            var uploaded = 0;

            if (total === 0) {
                // 没有资源文件，直接完成
                onComplete(null, compData);
                return;
            }

            // 上传每一个资源文件
            allFiles.forEach(function (filename) {
                var p = zip.file(filename).async('blob').then(function (blob) {
                    // 转为 File 对象以便上传
                    var parts = filename.split('/');
                    var baseName = parts[parts.length - 1];
                    var uploadFile = new File([blob], baseName, { type: blob.type || 'application/octet-stream' });
                    
                    return api.uploadFile(uploadFile).then(function(res) {
                        if (res.code === 200 && res.data) {
                            var newUrl = res.data;
                            // 替换 XML 中的相对路径为新的服务器路径
                            xmlContent = xmlContent.split(filename).join(newUrl);
                        }
                        uploaded++;
                        if (onProgress) onProgress(uploaded, total);
                    }).catch(function(e) {
                        console.error('上传资源失败:', filename, e);
                        uploaded++;
                        if (onProgress) onProgress(uploaded, total);
                    });
                });
                uploadPromises.push(p);
            });

            Promise.all(uploadPromises).then(function () {
                compData.content = xmlContent;
                onComplete(null, compData);
            });
        });
    }).catch(function (e) {
        onComplete(new Error('无法解析压缩包: ' + e.message));
    });
}
