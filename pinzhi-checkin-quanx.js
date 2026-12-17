/* 品质协会 | Quantumult X 远程版，登录即签到
启用合集重写、信任 MitM 后用 Safari 登录后打开手机个人中心或论坛首页
收到提示后手动运行任务。只向本站发送会话，不读取登录表单。切换账号前清除本脚本缓存。
可选：在本机 $prefs 的 pinzhi.account 中保存含 username、password 的 JSON 对象用于过期时登录一次；不要把凭据放在 URL 或公开配置中。
[task_local]
event-interaction <本脚本的远程地址>, tag=品质协会
*/
(function () {
  'use strict';
  const cfg = {};
  let root = 'https://www.pinzhi.org/';
  const loginPath = 'member.php?mod=logging&action=login&loginsubmit=yes&infloat=yes&lssubmit=yes&inajax=1';
  const key = 'pinzhi.session.v1', manual = '请用 Safari 登录后打开论坛首页';
  const rewrite = typeof $request !== 'undefined' && !!$request;
  const tell = msg => $notify('品质协会', '', msg);
  function stop(msg) { throw {notice: msg}; }
  function header(h, name) { return (h || {})[Object.keys(h || {}).find(k => k.toLowerCase() === name)] || ''; }
  function text(s) { return s.replace(/<[^>]*>/g,'').replace(/&nbsp;|\u00a0/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').trim(); }
  function mine(s) {
    if (!/\bdiscuz_uid\s*=\s*['"]?[1-9]\d*\b/.test(s) || !s.includes('action=logout')) return false;
    if (!cfg.username) return true;
    const block = s.match(/<div\b[^>]*\bid=['"]um['"][^>]*>([\s\S]*?)<\/div>/i);
    const area = block ? block[1] : s.split('action=logout')[0].slice(-2200);
    return (area.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi)||[]).some(a => text(a) === cfg.username);
  }
  function points(s) {
    const a = s.match(/<a\b[^>]*\bid=['"]extcreditmenu['"][^>]*>([\s\S]*?)<\/a>/i);
    const m = a && text(a[1]).match(/积分\s*[:：]\s*([\d,]+)/);
    return m ? m[1].replace(/,/g,'') : null;
  }
  const jar = Object.create(null);
  function put(pair, attrs) {
    const i = pair.indexOf('='); if (i < 1) return;
    const k = pair.slice(0,i).trim(), v = pair.slice(i+1).trim();
    if (!/^[\w.-]+$/.test(k) || /[\r\n;]/.test(v)) return;
    const exp = attrs.match(/;\s*expires=([^;]+)/i);
    if (!v || v === 'deleted' || /;\s*max-age=0\b/i.test(attrs) || (exp && Date.parse(exp[1]) <= Date.now())) delete jar[k];
    else jar[k] = v;
  }
  function load(c) { String(c || '').split(';').forEach(x => put(x,'')); }
  function merge(h) {
    [].concat(header(h,'set-cookie')).forEach(v => String(v).split(/\r?\n|,\s*(?=[\w.-]+=)/).forEach(x => put(x.split(';')[0],x)));
  }
  function cookies() { return Object.keys(jar).map(k => k+'='+jar[k]).join('; '); }
  let ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1';
  function save() {
    if (!Object.keys(jar).some(k => /_auth$/i.test(k)) || !ua) return false;
    const value = JSON.stringify({cookie:cookies(),ua:ua,root:root});
    $prefs.setValueForKey(value,key); return $prefs.valueForKey(key) === value;
  }
  const pending = 'pinzhi.pending.v2';
  function capture() {
    if (!/^https:\/\/(?:www\.)?pinzhi\.org\/(?:forum\.php|index\.php|home\.php)?(?:\?.*)?$/i.test($request.url)) return;
    if (/^https:\/\/pinzhi\.org\//i.test($request.url)) root='https://pinzhi.org/';
    ua = header($request.headers,'user-agent');
    load(header($request.headers,'cookie'));
    if (!Object.keys(jar).some(k => /_auth$/i.test(k))) return tell('重写已触发，未携带登录 Cookie，请登录后打开论坛首页');
    if (!ua) return tell('重写已触发，缺少浏览器 UA');
    const data = JSON.stringify({cookie:cookies(),ua:ua,root:root});
    if ([pending,key].some(k => $prefs.valueForKey(k)===data)) return tell('登录 Cookie 已缓存，请运行任务核验');
    $prefs.setValueForKey(data,pending);
    tell($prefs.valueForKey(pending)===data ? '已读取登录 Cookie，请运行任务核验' : '❌ 圈 X 暂存失败');
  }
  async function request(post) {
    const headers = {'User-Agent':ua, Referer:root, 'Cache-Control':'no-cache'};
    if (cookies()) headers.Cookie = cookies();
    const req = {url:root + (post ? loginPath : 'forum.php?mobile=no'),method:post?'POST':'GET',headers:headers,opts:{redirection:false,hints:false}};
    if (post) {
      headers['Content-Type']='application/x-www-form-urlencoded'; headers.Origin=root.slice(0,-1);
      req.body='username='+encodeURIComponent(cfg.username)+'&password='+encodeURIComponent(cfg.password)+'&quickforward=yes&handlekey=ls';
    }
    let r; try { r = await $task.fetch(req); } catch (_) { stop('网络请求失败，请检查论坛连接'); }
    const s = r.body || '', n = Number(r.statusCode);
    const stage = post ? '登录' : '论坛';
    if (String(header(r.headers,'cf-mitigated')).toLowerCase()==='challenge')
      stop(stage+' HTTP '+n+' | 响应头确认 Cloudflare 验证，请在 Safari 完成验证');
    const title = /<title[^>]*>\s*(?:Just a moment|请稍候|请稍等)/i.test(s);
    const marker = /cf-chl-|challenge-platform\/.+orchestrate|_cf_chl_opt/i.test(s);
    if (title && marker) stop(stage+' HTTP '+n+' | 疑似 Cloudflare 验证页，请在 Safari 核对');
    if ((title || marker) && !mine(s) && !/lsform|ls_username/.test(s))
      stop(stage+' HTTP '+n+' | 未确认登录，已保留缓存');
    if (n===429) stop('请求过于频繁，请稍后再试');
    if (!(n>=200 && n<300) && !(post && (n===302 || n===303))) stop('HTTP '+n+'，'+manual);
    merge(r.headers); return s;
  }
  async function run() {
    const account = JSON.parse($prefs.valueForKey('pinzhi.account') || '{}');
    cfg.username = account.username; cfg.password = account.password;
    const candidate = $prefs.valueForKey(pending);
    let old; try { old=JSON.parse(candidate || $prefs.valueForKey(key)||'null'); } catch (_) {}
    if (old && old.cookie && old.ua) { if (old.root==='https://pinzhi.org/') root=old.root; ua=old.ua; load(old.cookie); }
    if (!cookies() && !(cfg.username && cfg.password)) stop('未获取会话，请检查聚合重写与 MitM，'+manual);
    let page = await request(false);
    if (candidate && !mine(page)) { $prefs.removeValueForKey(pending); stop('已读取 Cookie，但未核实账号；原缓存未改动'); }
    if (!mine(page)) {
      if (/action=logout|\bdiscuz_uid\s*=\s*['"]?[1-9]/.test(page)) stop('无法核对当前账号，'+manual);
      if (!(cfg.username && cfg.password)) stop('缓存已失效，'+manual);
      if (!/lsform|ls_username|action=login|discuz_uid\s*=\s*['"]?0\b/i.test(page)) stop('未识别登录页，'+manual);
      const reply = text(await request(true));
      if (/验证码|安全提问|安全验证|驗證碼/.test(reply)) stop(manual);
      if (/登录失败|密码错误|密码不正确|尝试次数|锁定/.test(reply)) stop('登录被拒，请在浏览器核对账号密码');
      page = await request(false);
      if (!mine(page)) stop('未确认登录，'+manual);
    }
    const uid = page.match(/\bdiscuz_uid\s*=\s*['"]?([1-9]\d*)/)[1];
    const owner = $prefs.valueForKey('pinzhi.uid');
    if (owner && owner !== uid) { $prefs.removeValueForKey(pending); stop('账号已变更，未覆盖旧会话'); }
    const saved=save(), credit=points(page);
    if (saved) $prefs.setValueForKey(uid,'pinzhi.uid');
    if (saved && candidate) $prefs.removeValueForKey(pending);
    tell('✅ 登录成功 | '+(credit===null?'未读到总积分':'总积分：'+credit)+(saved?'':' | 未能缓存会话'));
  }
  if (rewrite) {
    try { capture(); } catch (_) { tell('❌ 获取会话失败'); } finally { $done({}); }
  } else run().catch(e => tell('❌ '+(e.notice || '脚本异常，请检查本地配置'))).then(()=>$done());
})();