var x=(u,p,o)=>new Promise((n,s)=>{var d=a=>{try{i(o.next(a))}catch(t){s(t)}},r=a=>{try{i(o.throw(a))}catch(t){s(t)}},i=a=>a.done?n(a.value):Promise.resolve(a.value).then(d,r);i((o=o.apply(u,p)).next())});import{v as g,l as _,z as f,F as v,y as c,P as k,D as m,R as b,r as h,aB as I}from"./vue-vendor-Dvf8Rpnp.js";import{D as S}from"./DeviceMonitorLayout-D3_haN86.js";import{a as q}from"./reportApi-DDpyGSK5.js";import{a6 as B,a5 as C,E as y}from"./element-plus-CarZ7V3a.js";import{_ as E}from"./_plugin-vue_export-helper-DlAUqK2U.js";import"./index-B4idj3nx.js";const D={class:"report-content-wrapper"},R=["src"],z=["srcdoc"],j=g({__name:"index",setup(u){const p=I(),o=h(!1),n=h(""),s=h(""),d=r=>x(this,null,function*(){var i,a;if(r){o.value=!0,n.value="",s.value="";try{const t=yield q(r);if(t.data&&(t.data.code===200||t.data.success)){let e=((i=t.data.result)==null?void 0:i.content)||((a=t.data.data)==null?void 0:a.content)||"";if(e.trim().startsWith("http://")||e.trim().startsWith("https://")){const l=localStorage.getItem("token")||localStorage.getItem("Access-Token")||"";e.includes("jimu-anonymous")&&l&&(e=e.replace("jimu-anonymous",l)),s.value=e.trim()}else if(e){const l="http://192.168.2.9:8085";e=e.replace(/(?:const|let|var)\s+\w+\s*=\s*['"`]\/ai\/sql\/.*['"`]/g,w=>w.replace("/ai/sql/",`${l}/ai/sql/`)),e=e.replace(/fetch\(['"`]\/ai\/sql\//g,`fetch('${l}/ai/sql/`);const A=localStorage.getItem("token")||localStorage.getItem("Access-Token")||"",L=localStorage.getItem("tenant_id")||"0";e=`<style>
          html, body {
            width: 100% !important;
            min-width: 100% !important;
            max-width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow-x: auto !important;
            background-color: #fff !important;
            box-sizing: border-box !important;
          }
          .report-container, .page-container, table, div, section {
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          /* 将原 2560*1600 下硬编码的 1350px/1400px/1500px/1600px/2000px/2560px 宽度统一重置为 100% 填满视口 */
          *[style*="width: 2560px"], *[style*="width:2560px"],
          *[style*="width: 2000px"], *[style*="width:2000px"],
          *[style*="width: 1800px"], *[style*="width:1800px"],
          *[style*="width: 1600px"], *[style*="width:1600px"],
          *[style*="width: 1500px"], *[style*="width:1500px"],
          *[style*="width: 1400px"], *[style*="width:1400px"],
          *[style*="width: 1350px"], *[style*="width:1350px"],
          *[style*="width: 1300px"], *[style*="width:1300px"] {
            width: 100% !important;
            max-width: 100% !important;
          }
        </style>`+e,n.value=e}}else y.error(t.data.message||"获取报表内容失败")}catch(t){console.error("获取报表内容失败:",t),y.error("获取报表内容失败，请检查网络")}finally{o.value=!1}}});return _(()=>p.params.id,r=>{r&&d(r)},{immediate:!0}),(r,i)=>{const a=C,t=B;return c(),f(S,{"hide-left":""},{right:v(()=>[k((c(),m("div",D,[s.value?(c(),m("iframe",{key:0,src:s.value,frameborder:"0",width:"100%",height:"100%",class:"report-iframe"},null,8,R)):n.value?(c(),m("iframe",{key:1,srcdoc:n.value,frameborder:"0",width:"100%",height:"100%",class:"report-iframe"},null,8,z)):o.value?b("",!0):(c(),f(a,{key:2,description:"未找到报表内容"}))])),[[t,o.value]])]),_:1})}}}),V=E(j,[["__scopeId","data-v-cf028667"]]);export{V as default};
