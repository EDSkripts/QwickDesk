module.exports=[67208,a=>{"use strict";return a.a(async(b,c)=>{try{var d=a.i(229286),e=b([d]);[d]=e.then?(await e)():e,a.s(["f",0,async function(a,b,c){let e=new Date,f=new Date(e.getTime()+1e3*c);await d.r.$executeRaw`
    INSERT INTO RateLimitBucket (\`key\`, \`count\`, resetAt)
    VALUES (${a}, 1, ${f})
    ON DUPLICATE KEY UPDATE
      \`count\` = IF(resetAt < ${e}, 1, \`count\` + 1),
      resetAt = IF(resetAt < ${e}, ${f}, resetAt)`;let g=await d.r.rateLimitBucket.findUnique({where:{key:a}}),h=Math.max(0,Math.ceil((new Date(g.resetAt).getTime()-e.getTime())/1e3));return{ok:g.count<=b,retryAfter:h}}]),c()}catch(a){c(a)}},!1)},53705,a=>{a.v(b=>Promise.all(["server/chunks/0d-b_@prisma_client_runtime_query_compiler_fast_bg_mysql_mjs_18f_3-9yul4gi._.js"].map(b=>a.l(b))).then(()=>b(854974)))},976455,a=>{a.v(b=>Promise.all(["server/chunks/19bi_client_runtime_query_compiler_fast_bg_mysql_wasm-base64_mjs_0d45vr32iem3_._.js"].map(b=>a.l(b))).then(()=>b(846233)))},916005,a=>{a.v(b=>Promise.all(["server/chunks/[externals]_node_buffer_00a6lhv6h6iwy._.js"].map(b=>a.l(b))).then(()=>b(951615)))}];

//# sourceMappingURL=%5Broot-of-the-server%5D__0r2_nb-3wy7es._.js.map