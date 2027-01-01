package web

import (
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os/exec"
	"strings"
	"testing"
)

func TestBrowserRuntimeMapsWorkbenchWebSocketsAndAlreadyProxiedURLs(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node.js unavailable")
	}
	target, _ := url.Parse("http://127.0.0.1:4242")
	script := `
const assert = require('node:assert/strict');
globalThis.window = globalThis;
globalThis.location = { protocol: 'http:', host: 'workbench:8090', origin: 'http://workbench:8090', pathname: '/', search: '', hash: '' };
globalThis.parent = { postMessage() {} };
const submits = [];
globalThis.document = { addEventListener(name, fn) { if(name==='submit') submits.push(fn) } };
window.Element = class { setAttribute(name, value) { this[name + 'Attribute'] = value; } };
window.HTMLScriptElement = class extends Element {};
window.HTMLLinkElement = class extends Element {};
for (const [Ctor, property] of [[HTMLScriptElement, 'src'], [HTMLLinkElement, 'href']]) {
  Object.defineProperty(Ctor.prototype, property, { configurable:true, enumerable:true,
    get() { return this['_' + property]; }, set(value) { this['_' + property] = value; } });
}

globalThis.history = { pushState() {}, replaceState() {} };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: {} });
const sent = [];
window.fetch = (input,init) => { sent.push(String(input)); return init };
window.XMLHttpRequest = class {
  static DONE = 4;
  open(method,url,...args){ this.url=url; this.args=args; this.headers=new Headers() }
  setRequestHeader(name,value){ this.headers.append(name,value) }
};
window.WebSocket = function(input) { sent.push(input); };
window.open = () => {};
` + browserHTTPNavigationRuntime(target, "/") + `
` + browserHTTPRuntime("aHR0cDovLzEyNy4wLjAuMTo0MjQy", target, "/") + `
new WebSocket('ws://workbench:8090/api/remote.mux');
assert.equal(sent.pop(), 'ws://workbench:8090/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy/api/remote.mux');
const mounted = 'http://workbench:8090/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy/api/settings';
const statePath = mounted.replace('/api/settings','/custom/v2/state');
const original = {Authorization:'Bearer console-test','X-Console-Revision':'r1'};
for (const protocol of ['http:', 'https:']) {
  location.protocol = protocol;
  location.origin = protocol + '//workbench:8090';
  const url = statePath.replace('http:', protocol);
  const options = fetch(url,{headers:original});
  assert.equal(sent.pop(),url);
  assert.equal(options.headers.get('Authorization'),null);
  assert.equal(options.headers.get('X-ALX-Upstream-Authorization'),'Bearer console-test');
  assert.equal(options.headers.get('X-Console-Revision'),'r1');
  assert.equal(options.headers.get('X-ALX-Upstream-Target'),'aHR0cDovLzEyNy4wLjAuMTo0MjQy');
  assert.equal(options.redirect,undefined);
  assert.equal(original.Authorization,'Bearer console-test');
  const login = fetch(url.replace('/state','/auth-login'),{method:'POST',headers:{Authorization:'Bearer '}});
  assert.equal(login.headers.has('Authorization'),false);
  assert.equal(login.headers.has('X-ALX-Upstream-Authorization'),false);
  const viaRequest = fetch(new Request(url,{headers:original}));
  assert.equal(viaRequest.headers.get('X-ALX-Upstream-Authorization'),'Bearer console-test');
  const cross = fetch('http://127.0.0.1:5050/state',{headers:original});
  assert.equal(cross.headers.has('Authorization'),false);
  assert.equal(cross.headers.has('X-ALX-Upstream-Authorization'),false);
  const xhr = new XMLHttpRequest();
  assert.equal(XMLHttpRequest.DONE,4);
  xhr.open('POST','/custom/login',true);
  xhr.setRequestHeader('aUtHoRiZaTiOn','Basic YTpi');
  xhr.setRequestHeader('X-Trace','trace');
  assert.deepEqual(xhr.args,[true]);
  assert.equal(xhr.headers.get('X-ALX-Upstream-Target'),'aHR0cDovLzEyNy4wLjAuMTo0MjQy');
  assert.equal(xhr.headers.get('X-ALX-Upstream-Authorization'),'Basic YTpi');
  assert.equal(xhr.headers.get('Authorization'),null);
  assert.equal(xhr.headers.get('X-Trace'),'trace');
  xhr.setRequestHeader('Authorization','part-two');
  assert.equal(xhr.headers.get('X-ALX-Upstream-Target'),'aHR0cDovLzEyNy4wLjAuMTo0MjQy');
  assert.equal(xhr.headers.get('X-ALX-Upstream-Authorization'),'Basic YTpi, part-two');
  xhr.open('GET','http://127.0.0.1:5050/info');
  xhr.setRequestHeader('Authorization','Custom app-test');
  assert.equal([...xhr.headers].length,0);
  xhr.open('GET','https://example.org/direct');
  xhr.setRequestHeader('Authorization','Custom direct-test');
  assert.equal(xhr.headers.get('Authorization'),'Custom direct-test');
  const other = fetch('https://example.org/api/console/state',{headers:original});
  assert.equal(new Headers(other.headers).has('X-ALX-Upstream-Authorization'),false);
}
location.protocol='http:';
location.origin='http://workbench:8090';
// A form without an action exposes the document URL through its action property.
// Include a proxy root without a trailing slash, as well as a normal console URL.
for (const url of [mounted.split('/api/settings')[0], mounted]) {
  const form = {
    getAttribute: () => null,
    get action() { return url },
    set action(value) { assert.fail('implicit action overwritten') }
  };
  const event = {target: form, preventDefault(){assert.fail('login intercepted')}};
  submits.forEach(fn => fn(event));
}
const bundle = '/plugins/??@deepseek-ai/dsh-client-hmr/client.js,@alemonx/dsh-workspace-entry/client.js&rev=test';
const expectedBundle = '/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy' + bundle;
const scriptElement = new HTMLScriptElement();
scriptElement.src = bundle;
assert.equal(scriptElement.src, expectedBundle);
scriptElement.setAttribute('src', bundle);
assert.equal(scriptElement.srcAttribute, expectedBundle);
scriptElement.src = expectedBundle;
assert.equal(scriptElement.src, expectedBundle);
scriptElement.src = 'https://cdn.example.com/client.js';
assert.equal(scriptElement.src, 'https://cdn.example.com/client.js');
const stylesheet = new HTMLLinkElement();
stylesheet.href = '/plugins/theme.css';
assert.equal(stylesheet.href, '/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy/plugins/theme.css');
fetch(new URL(mounted));
assert.equal(sent.pop(), mounted);
new WebSocket(mounted.replace('http:', 'ws:'));
assert.equal(sent.pop(), mounted.replace('http:', 'ws:'));
`
	output, err := exec.Command(node, "-e", script).CombinedOutput()
	if err != nil {
		t.Fatalf("browser runtime URL mapping failed: %v\n%s", err, strings.TrimSpace(string(output)))
	}
}

func TestBrowserNavigationKeepsProxyLinksInternal(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node.js unavailable")
	}
	target, _ := url.Parse("http://127.0.0.1:17118")
	script := `
const assert = require('node:assert/strict');
globalThis.window = globalThis;
globalThis.location = new URL('https://workbench.example:443/');
const messages = [], clicks = [], submits = [];
globalThis.parent = { postMessage(data) { messages.push(data.url) } };
globalThis.document = { addEventListener(name, fn) { if(name==='click') clicks.push(fn); if(name==='submit') submits.push(fn) } };
globalThis.open = () => assert.fail('unexpected native open');
` + browserHTTPNavigationRuntime(target, "/") + `
const path = '/apps/alemonjs-agent-link/?tab=1#settings';
const logical = 'http://127.0.0.1:17118' + path;
const href = 'https://workbench.example:443/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMToxNzExOA' + path;
function click(href,target){
  const anchor={href,target,hasAttribute:()=>false};
  const event={target:{closest:()=>anchor},preventDefault(){this.defaultPrevented=true}};
  clicks.forEach(fn=>fn(event));
  return !!event.defaultPrevented;
}
function submit(action,submitter){
  const form={action,method:'post',getAttribute:()=>action};
  const event={target:form,submitter,preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){}};
  submits.forEach(fn=>fn(event));
  return !!event.defaultPrevented;
}
assert.equal(submit(href),false);
assert.equal(submit('https://example.org/login'),true);
assert.equal(submit('',{hasAttribute:()=>true,getAttribute:()=> 'https://example.org/save',formAction:'https://example.org/save',formMethod:'post'}),true);
assert.deepEqual(messages.splice(0),['https://example.org/login','https://example.org/save']);
assert.equal(click(href,''),false);
assert.equal(click(href,'_blank'),true);
open(href);
open(new URL(href));
open(new URL(href).pathname + new URL(href).search + new URL(href).hash);
assert.equal(click('https://example.org/','_blank'),true);
assert.deepEqual(messages,[logical,logical,logical,logical,'https://example.org/']);
`
	if output, err := exec.Command(node, "-e", script).CombinedOutput(); err != nil {
		t.Fatalf("browser navigation failed: %v\n%s", err, output)
	}
}

func TestBrowserAuthenticatedRedirectsStayOnTarget(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Location", r.URL.Query().Get("to"))
		w.WriteHeader(http.StatusTemporaryRedirect)
	}))
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	prefix := browserHTTPProxyPrefix(target)
	for _, tc := range []struct{ location, want string }{
		{"/home?x=1", prefix + "home?x=1"},
		{"../profile", prefix + "profile"},
		{"?page=1", prefix + "dir/login?page=1"},
		{upstream.URL + "/ok", prefix + "ok"},
		{"//other.example/next", ""},
		{"https://other.example/next", ""},
		{"/%2e%2e/escape", ""},
		{"/api/v1/browser/http/other/next", ""},
	} {
		req := httptest.NewRequest(http.MethodGet, prefix+"dir/login?to="+url.QueryEscape(tc.location), nil)
		req.Header.Set(browserAuthHeader, "Custom test")
		req.Header.Set(browserTargetHeader, base64.RawURLEncoding.EncodeToString([]byte(upstream.URL)))
		rec := httptest.NewRecorder()
		(&server{}).browserHTTPProxyHandler(rec, req)
		status := http.StatusTemporaryRedirect
		if tc.want == "" {
			status = http.StatusBadGateway
		}
		if rec.Code != status || rec.Header().Get("Location") != tc.want {
			t.Errorf("redirect %q: status %d, location %q", tc.location, rec.Code, rec.Header().Get("Location"))
		}
	}
}

func TestBrowserCookiePaths(t *testing.T) {
	const mount = "/api/v1/browser/http/site/"
	res := &http.Response{Header: make(http.Header), Request: httptest.NewRequest("GET", "http://app.test/team/login", nil)}
	res.Header.Add("Set-Cookie", "session=global; Path=/; HttpOnly")
	res.Header.Add("Set-Cookie", "session=private; Path=/team; Domain=app.test; HttpOnly")
	res.Header.Add("Set-Cookie", "view=summary; SameSite=Lax")
	isolateBrowserHTTPCookies(res, "site_", mount)
	cookies := res.Cookies()
	if len(cookies) != 3 || cookies[0].Path != mount || cookies[1].Path != mount+"team" || cookies[2].Path != mount+"team" || cookies[1].Domain != "" || !cookies[1].HttpOnly || cookies[2].SameSite != http.SameSiteLaxMode {
		t.Fatal("cookie scopes or attributes changed")
	}
}

func TestBrowserScriptCookiePaths(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node.js unavailable")
	}
	script := `
const assert = require('node:assert/strict');
const mount='/api/v1/browser/http/site/';
globalThis.window=globalThis;
globalThis.location=new URL('https://workbench.example'+mount+'team/login');
let saved;
globalThis.Document=class {
  get cookie(){return 'workbench=local; alxbrowser_other_session=foreign; alxbrowser_site_session=app'}
  set cookie(value){saved=value}
};
globalThis.document=new Document();
` + browserStorageBootstrap("site") + `
assert.equal(document.cookie,'session=app');
document.cookie='session=app; Domain=app.test; Path=/; Secure';
assert.equal(saved,'alxbrowser_site_session=app; Secure;Path='+mount);
document.cookie='session=view; path=/team; SameSite=Lax';
assert.equal(saved,'alxbrowser_site_session=view; SameSite=Lax;Path='+mount+'team');
document.cookie='view=summary';
assert.equal(saved,'alxbrowser_site_view=summary;Path='+mount+'team');
`
	if out, err := exec.Command(node, "-e", script).CombinedOutput(); err != nil {
		t.Fatalf("browser cookies: %v\n%.500s", err, out)
	}
}

// Exercise the actual HTML delivered by "Open app", including the workbench
// cookie and a distinct application bearer on the first request after login.
func TestRobotAppProxyLoginThenState(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("Node.js unavailable")
	}
	token := robotAppToken("/bots/demo")
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := r.Cookie(authCookieName); err == nil || r.Header.Get(browserAuthHeader) != "" || r.Header.Get(browserTargetHeader) != "" {
			t.Error("management cookie or transport headers reached upstream")
		}
		switch r.URL.Path {
		case "/":
			w.Header().Set("Content-Type", "text/html")
			w.Write([]byte("<html><head><script src='app.js'></script></head></html>"))
		case "/login":
			if r.Header.Get("Authorization") != "" {
				t.Error("unexpected authorization at login")
			}
			writeJSON(w, 200, map[string]string{"token": "fixture-app"})
		case "/state":
			if r.Header.Get("Authorization") != "Bearer fixture-app" {
				w.WriteHeader(401)
				return
			}
			w.WriteHeader(200)
		case "/redirect":
			w.Header().Set("Location", "/state")
			w.WriteHeader(307)
		case "/outside":
			w.Header().Set("Location", "https://example.invalid/")
			w.WriteHeader(302)
		default:
			w.WriteHeader(404)
		}
	}))
	defer upstream.Close()
	target, _ := url.Parse(upstream.URL)
	s := &server{}
	proxy := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.authToken(r) != "fixture-workbench" {
			w.WriteHeader(401)
			return
		}
		serveRobotAppProxy(w, r, target, token, robotAppScope(token, workbenchToken(r)))
	}))
	defer proxy.Close()
	script := `
const assert=require("node:assert/strict");
global.window=global;
global.location=new URL(process.argv[1]);
global.document={baseURI:location.href};
global.XMLHttpRequest=class {
 open(method,url){this.url=url;this.headers=new Headers()}
 setRequestHeader(k,v){this.headers.set(k,v)}
};
const raw=fetch;
global.fetch=(url,init={})=>{
 const headers=new Headers(init.headers || url.headers);
 headers.set('Cookie','alx_session=fixture-workbench');
 return raw(url,{...init,headers});
};
(async()=>{
 const html=await (await fetch(location.href)).text();
 const headers={Authorization:'Bearer fixture-app'};
 assert.equal((await fetch(location.href+'state',{headers})).status,401);
 const first=html.match(/<script>([\s\S]*?)<\/script>/);
 assert.ok(first && first.index<html.indexOf('app.js'));
 eval(first[1]);
 const login=await fetch('./login',{method:'POST',headers:{Authorization:'Bearer '}});
 const app={Authorization:'Bearer '+(await login.json()).token};
 assert.equal((await fetch('./state',{headers:app})).status,200);
 assert.equal((await fetch(new Request(location.href+'state',{headers:app}))).status,200);
 assert.equal((await fetch('./redirect',{headers:app})).status,200);
 assert.equal((await fetch('./outside',{headers:app,redirect:'manual'})).status,502);
 const xhr=new XMLHttpRequest();
 xhr.open('GET','./state');
 xhr.setRequestHeader('Authorization',app.Authorization);
 assert.equal(xhr.headers.has('Authorization'),false);
 assert.equal((await raw(xhr.url,{headers:{...Object.fromEntries(xhr.headers),Cookie:'alx_session=fixture-workbench'}})).status,200);
 xhr.open('GET','../other/state');
 xhr.setRequestHeader('Authorization',app.Authorization);
 assert.equal(xhr.headers.has('X-ALX-Upstream-Authorization'),false);
})().catch(e=>{console.error(e);process.exitCode=1});
`
	if out, err := exec.Command(node, "-e", script, proxy.URL+robotAppMount+token+"/").CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, out)
	}
}
