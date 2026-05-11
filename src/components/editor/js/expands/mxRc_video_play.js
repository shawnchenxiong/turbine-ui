/* eslint-disable */

import {mxConstants, mxShape, mxUtils} from "../../core/mxgraph";

import moment from "../utils/moment";
import Player from 'xgplayer';
import FlvPlugin from 'xgplayer-flv';
import HlsPlugin from 'xgplayer-hls';

// 已创建的播放器实例缓存，避免重复创建
const playerInstances = {};

// ===================== WebRTC 播放器 =====================

function webrtcPlayer(urls, container) {
    container.innerHTML = '';
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'fill';
    video.style.background = '#000';
    container.appendChild(video);

    trySignalUrls(urls, 0, video, container);
}

function trySignalUrls(urls, index, video, container) {
    if (index >= urls.length) {
        container.innerHTML = '<div style="color:white;padding:20px;text-align:center;height:100%;display:flex;align-items:center;justify-content:center;background:#000;flex-direction:column;">' +
            '<span>WebRTC 播放失败</span>' +
            '<span style="font-size:12px;color:#aaa;margin-top:5px;">所有信令地址均无法连接</span></div>';
        return;
    }

    const url = urls[index];
    console.log('[WebRTC] 尝试信令地址 (' + (index + 1) + '/' + urls.length + '):', url);

    const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.addTransceiver('audio', { direction: 'recvonly' });

    pc.ontrack = function(event) {
        if (event.streams && event.streams[0]) {
            video.srcObject = event.streams[0];
        }
    };

    pc.createOffer().then(function(offer) {
        return pc.setLocalDescription(offer);
    }).then(function() {
        return waitForIceGathering(pc, 2000);
    }).then(function() {
        return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/sdp' },
            body: pc.localDescription.sdp
        });
    }).then(function(response) {
        if (!response.ok) {
            console.warn('[WebRTC] 信令失败 HTTP ' + response.status + ':', url);
            pc.close();
            trySignalUrls(urls, index + 1, video, container);
            return null;
        }
        return response.text();
    }).then(function(sdpAnswer) {
        if (!sdpAnswer) return;
        return pc.setRemoteDescription(new RTCSessionDescription({
            type: 'answer',
            sdp: sdpAnswer
        }));
    }).then(function() {
        if (video.srcObject) {
            console.log('[WebRTC] 连接建立成功:', url);
        }
    }).catch(function(err) {
        console.warn('[WebRTC] 信令异常:', url, err.message || err);
        try { pc.close(); } catch(e) {}
        trySignalUrls(urls, index + 1, video, container);
    });
}

function waitForIceGathering(pc, timeoutMs) {
    return new Promise(function(resolve) {
        if (pc.iceGatheringState === 'complete') return resolve();
        let done = false;
        pc.onicegatheringstatechange = function() {
            if (pc.iceGatheringState === 'complete' && !done) {
                done = true;
                resolve();
            }
        };
        setTimeout(function() { if (!done) { done = true; resolve(); } }, timeoutMs);
    });
}

function buildWebrtcUrls(rawUrl) {
    let url = rawUrl;
    if (url.toLowerCase().startsWith('webrtc://')) {
        url = url.replace(/^webrtc:\/\//i, 'http://');
    }
    const urls = [url];
    const base = url.replace(/\/+$/, '');
    if (!base.toLowerCase().endsWith('/whep')) {
        urls.push(base + '/whep');
    }
    return urls;
}

// ===================== 原生 HLS =====================

const _probeVideo = typeof document !== 'undefined' ? document.createElement('video') : null;
const nativeHlsSupported = _probeVideo && (_probeVideo.canPlayType('application/vnd.apple.mpegurl') !== '');

function hlsNativePlayer(url, container, poster, hideUI) {
    container.innerHTML = '';
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.controls = !hideUI;
    video.poster = poster || '';
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'fill';
    video.style.background = '#000';
    video.src = url;
    container.appendChild(video);
}

// ===================== 格式检测 =====================

function detectFormat(url) {
    const u = url.toLowerCase();
    if (u.indexOf('.flv') > -1 || u.startsWith('ws://') || u.startsWith('wss://') || u.indexOf('flv=') > -1) return 'flv';
    if (u.indexOf('.m3u8') > -1 || u.indexOf('hls=') > -1) return 'hls';
    if (u.indexOf('.mjpg') > -1 || u.indexOf('.mjpeg') > -1 || u.indexOf('mjpeg=1') > -1) return 'mjpeg';
    if (u.startsWith('webrtc://') || u.indexOf('webrtc=1') > -1 || u.indexOf('/webrtc/') > -1 || u.endsWith('/whep')) return 'webrtc';
    if (/\.(mp4|webm|ogg|ogv|mov|avi|mkv)(\?.*)?$/i.test(url)) return 'native';
    return 'webrtc-auto';
}

// ===================== 初始化播放器 =====================

function initPlayer(divId, playUrl, poster, hideUI, w, h) {
    if (playerInstances[divId]) {
        try { playerInstances[divId].destroy(); } catch (e) {}
        delete playerInstances[divId];
    }

    const dom = document.getElementById(divId);
    if (!dom) return;

    // 阻止事件冒泡到 mxGraph，防止拖拽冲突
    dom.addEventListener('mousedown', function(e) { e.stopPropagation(); }, false);
    dom.addEventListener('touchstart', function(e) { e.stopPropagation(); }, { passive: false });
    dom.addEventListener('pointerdown', function(e) { e.stopPropagation(); }, false);

    const format = detectFormat(playUrl);
    console.log('[播放器] 格式:', format, 'URL:', playUrl);
    startPlayback(dom, playUrl, format, poster, hideUI, w, h, divId);
}

// ===================== 统一播放入口 =====================

function startPlayback(dom, playUrl, format, poster, hideUI, w, h, divId) {
    let plugins = [];
    let isLive = false;

    switch (format) {
        case 'mjpeg':
            dom.innerHTML = '<img src="' + playUrl + '" style="width:100%;height:100%;object-fit:fill;" />';
            return;

        case 'webrtc':
        case 'webrtc-auto':
            webrtcPlayer(buildWebrtcUrls(playUrl), dom);
            if (format === 'webrtc-auto') {
                const checkFallback = setTimeout(function() {
                    const errDiv = dom.querySelector('div[style*="flex-direction:column"]');
                    if (errDiv && errDiv.textContent.includes('WebRTC 播放失败')) {
                        console.warn('[播放器] WebRTC 失败，回退到原生播放');
                        startPlayback(dom, playUrl, 'native', poster, hideUI, w, h, divId);
                    }
                }, 8000);
                const videoEl = dom.querySelector('video');
                if (videoEl) {
                    videoEl.addEventListener('playing', function() { clearTimeout(checkFallback); });
                }
            }
            return;

        case 'flv':
            plugins.push(FlvPlugin);
            isLive = true;
            break;

        case 'hls':
            if (nativeHlsSupported) {
                hlsNativePlayer(playUrl, dom, poster, hideUI);
                return;
            }
            plugins.push(HlsPlugin);
            break;

        default:
            break;
    }

    const config = {
        "id": divId,
        width: w,
        height: h,
        "url": playUrl,
        "playsinline": true,
        "poster": poster,
        "plugins": plugins,
        "videoInit": true,
        "isLive": isLive,
        "closeVideoClick": true,
        "closeVideoDblclick": true,
        "controls": !hideUI,
    };

    if (format === 'flv') {
        config.flv = {
            targetLatency: 1,
            maxLatency: 2,
            disconnectTime: 0,
            fetchOptions: { mode: 'cors' }
        };
        config.mse = { liveBuffer: 0.2 };
    }

    if (format === 'hls') {
        config.hls = { fetchOptions: { mode: 'cors' } };
    }

    try {
        const player = new Player(config);
        playerInstances[divId] = player;
    } catch (error) {
        console.error("[播放器] xgplayer 初始化失败:", error);
        dom.innerHTML = '<div style="color:white;padding:20px;text-align:center;height:100%;display:flex;align-items:center;justify-content:center;background:#000;flex-direction:column;">' +
            '<span>播放器初始化失败</span>' +
            '<span style="font-size:12px;color:#aaa;margin-top:5px;">' + (error.message || error) + '</span></div>';
    }
}

// ===================== mxGraph Shape =====================

export default mxRc_video_play;

function mxRc_video_play(bounds, fill, stroke, strokewidth) {
    mxShape.call(this);
    this.bounds = bounds;
    this.fill = fill;
    this.stroke = stroke;
    this.strokewidth = null != strokewidth ? strokewidth : 0;
}

mxUtils.extend(mxRc_video_play, mxShape);
mxRc_video_play.prototype.cst = {
    SHAPE_NAME: 'mxgraph.rc.mxRc_video_play',
};
mxRc_video_play.prototype.paintVertexShape = function (c, x, y, w, h) {
    this.foreground(c, x, y, w, h);
};
mxRc_video_play.prototype.foreground = function (c, x, y, w, h) {
    if (this.antiAlias) {
        const cell = this.state.cell;
        const divId = 'div_mxRc_video_' + cell.id;
        cell.setAttribute('divId', divId);
        const graph = this.state.view.graph;
        const style = graph.getCellStyle(cell);
        let playUrl = style['playUrl'];
        let hideUI = style['hideUI'] == '1';
        let poster = style['poster'];

        if(!graph.isChromeless && !playUrl){
            playUrl = 'http://s2.pstatp.com/cdn/expire-1-M/byted-player-videos/1.0.0/xgplayer-demo.mp4';
        }

        let htmlStr = '';
        if(graph.isChromeless){
            // 运行组态：创建播放容器，稍后自动播放
            htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div" style="width:' + w + 'px;height:' + h + 'px;overflow:hidden"></div>';
        } else {
            // 编辑器：显示播放按钮占位符，点击后手动播放
            htmlStr = '<div id="' + divId + '" class="rc_custom_view_outer_div" style="width:' + w + 'px;height:' + h + 'px;overflow:hidden;background:#1a1a2e;line-height:' + h + 'px;text-align:center;cursor:pointer;">' +
                '<div style="display:inline-block;vertical-align:middle;line-height:normal;">' +
                '<div class="rcui-icon rcui-icon-play" style="color:#FFF;font-size:28px;opacity:0.6;"></div>' +
                '</div></div>';
        }

        c.text(x, y, w, h, htmlStr, mxConstants.ALIGN_LEFT, mxConstants.ALIGN_TOP, 0, 'html', 0, 0, 0);

        if(!playUrl) return;

        if(graph.isChromeless){
            // 运行组态：自动播放
            setTimeout(function() {
                initPlayer(divId, playUrl, poster, hideUI, w, h);
            }, 100);
        } else {
            // 编辑器：点击播放按钮后手动播放
            setTimeout(function() {
                const dom = document.getElementById(divId);
                if (!dom || dom._playBound) return;
                dom._playBound = true;
                dom.addEventListener('click', function handler() {
                    if (dom._playing) return;
                    dom._playing = true;
                    dom.style.cursor = 'default';
                    dom.removeEventListener('click', handler);
                    initPlayer(divId, playUrl, poster, hideUI, w, h);
                });
            }, 200);
        }
    }
};
