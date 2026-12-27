package web

import (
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
window.XMLHttpRequest = function() {};
window.WebSocket = function(input) { sent.push(input); };
window.open = () => {};
` + browserHTTPNavigationRuntime(target, "/") + `
` + browserHTTPRuntime("test", target, "/") + `
new WebSocket('ws://workbench:8090/api/remote.mux');
assert.equal(sent.pop(), 'ws://workbench:8090/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy/api/remote.mux');
const mounted = 'http://workbench:8090/api/v1/browser/http/aHR0cDovLzEyNy4wLjAuMTo0MjQy/api/settings';
const statePath = mounted.replace('/api/settings','/api/console/state');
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
  assert.equal(options.redirect,'error');
  assert.equal(original.Authorization,'Bearer console-test');
  const login = fetch(url.replace('/state','/auth-login'),{method:'POST',headers:{Authorization:'Bearer '}});
  assert.equal(login.headers.has('Authorization'),false);
  assert.equal(login.headers.has('X-ALX-Upstream-Authorization'),false);
  const viaRequest = fetch(new Request(url,{headers:original}));
  assert.equal(viaRequest.headers.get('X-ALX-Upstream-Authorization'),'Bearer console-test');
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
