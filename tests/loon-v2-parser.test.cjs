const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const test = require('node:test')

const parser = fs.readFileSync(path.join(__dirname, '..', 'Rewrite-Parser.beta.js'), 'utf8')
const stableParser = fs.readFileSync(path.join(__dirname, '..', 'Rewrite-Parser.js'), 'utf8')
const ruleParser = fs.readFileSync(path.join(__dirname, '..', 'rule-parser.beta.js'), 'utf8')

async function convert(source, target, httpBodies = {}, sourceType = 'loon-plugin', queryParams = {}, runtime = {}) {
  let doneValue
  const notifications = []
  const logs = []
  const encoded = encodeURIComponent(source)
  const extraQuery = Object.entries(queryParams)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')
  const sourceUrl = runtime.sourceUrl || 'http://local.text'
  const requestUrl = `https://script.hub/file/_start_/${sourceUrl}/_end_/?type=${sourceType}&target=${target}&localtext=${encoded}${extraQuery ? `&${extraQuery}` : ''}`

  const context = {
    console: {
      log: (...args) => logs.push(args.join(' ')),
      warn: (...args) => logs.push(args.join(' ')),
      error: (...args) => logs.push(args.join(' ')),
    },
    Date,
    Error,
    JSON,
    Math,
    RegExp,
    String,
    Number,
    Object,
    Array,
    Map,
    Set,
    URL,
    URLSearchParams,
    Promise,
    Uint8Array,
    TextEncoder,
    TextDecoder,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isFinite,
    setTimeout,
    clearTimeout,
    $request: { url: requestUrl, method: 'GET', headers: runtime.requestHeaders || {} },
    $response: { body: '' },
    $done: value => {
      doneValue = value
    },
    $argument: runtime.argument || '',
    $environment: { 'surge-version': 'test' },
    $persistentStore: {
      read: key => runtime.store?.[key] ?? null,
      write: () => true,
    },
    $notification: {
      post: (...args) => notifications.push(args),
    },
    $httpClient: {
      get: (options, callback) => {
        const body = Object.prototype.hasOwnProperty.call(httpBodies, options?.url) ? httpBodies[options.url] : ''
        const status = runtime.httpStatus || 200
        callback(null, { status, statusCode: status, headers: {} }, body)
      },
      post: (options, callback) => callback(null, { status: 200, statusCode: 200, headers: {} }, ''),
    },
  }
  context.globalThis = context

  vm.runInNewContext(runtime.parser || parser, context, { filename: runtime.parser ? 'rule-parser.beta.js' : 'Rewrite-Parser.beta.js' })
  for (let i = 0; i < 100 && !doneValue; i++) await new Promise(resolve => setTimeout(resolve, 5))
  assert.ok(doneValue, `${target} conversion did not finish`)
  const body = doneValue?.response?.body ?? doneValue?.body ?? ''
  return { body, notifications, logs }
}

function sectionLines(body, sectionName) {
  const headers = ['[Rule]', '[Rewrite]', '[Script]', '[Body Rewrite]', '[Header Rewrite]', '[Map Local]', '[MITM]']
  const header = `[${sectionName}]`
  const start = body.indexOf(header)
  assert.ok(start >= 0, `${header} is missing`)
  const next = headers
    .map(candidate => body.indexOf(candidate, start + header.length))
    .filter(index => index >= 0)
    .sort((a, b) => a - b)[0] ?? body.length
  return body
    .slice(start + header.length, next)
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
}

test('native Rewrite actions use the supported target matrix without losing rules', async () => {
  const source = [
    'request if ${url} ~= /move/ then redirect(302, "https://example.com/new")',
    'response if ${url} ~= /json/ then response.json.delete("ad")',
    'response if ${url} ~= /body/ then response.body.replace(/old/, "new")',
    'response if ${url} ~= /header/ then response.header.set("X-Test", "yes")',
    'request if ${url} ~= /mock/ then reject_dict(201)',
  ].join('\n')
  for (const target of ['surge-module', 'shadowrocket-module', 'loon-plugin', 'stash-stoverride']) {
    const { body, notifications } = await convert(source, target)
    assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
    if (target === 'loon-plugin') {
      for (const line of source.split('\n')) assert.ok(body.includes(line))
    } else if (target === 'stash-stoverride') {
      assert.match(body, /url-rewrite:[\s\S]*https:\/\/example.com\/new 302/)
      assert.match(body, /body-rewrite:[\s\S]*response-jq.*delpaths/)
      assert.match(body, /response-replace-regex.*old.*new/)
      assert.match(body, /header-rewrite:[\s\S]*response-add/)
      assert.match(body, /body response-replace-regex old new/)
      assert.match(body, /echoResponse/)
      assert.doesNotMatch(body, /reject-dict/)
    } else {
      assert.equal(sectionLines(body, 'Map Local').length, 1)
      assert.equal(sectionLines(body, 'Body Rewrite').length, 2)
      assert.equal(sectionLines(body, 'Header Rewrite').length, 2)
    }
  }
  const unknown = await convert(source, 'unknown-module')
  assert.match(JSON.stringify(unknown.notifications), /当前目标不支持转换：unknown-module/)
})

test('Stash metadata emits one category when Surge declares category and tag', async () => {
  const source = [
    '#!name=Metadata fixture',
    '#!category=Explicit category',
    '#!tag=tag-one, tag-two',
    '[Rule]',
    'DOMAIN,example.com,DIRECT',
  ].join('\n')
  const { body } = await convert(source, 'stash-stoverride', {}, 'surge-module')

  assert.equal((body.match(/^category: \|-$/gm) || []).length, 1)
  assert.match(body, /category: \|-\n  Explicit category\n/)
  assert.doesNotMatch(body, /tag-one|tag-two/)
})

test('Stash metadata falls back to tag when no explicit category exists', async () => {
  const source = [
    '#!name=Tag-only fixture',
    '#!tag=tag-one, tag-two',
    '[Rule]',
    'DOMAIN,example.com,DIRECT',
  ].join('\n')
  const { body } = await convert(source, 'stash-stoverride', {}, 'surge-module')

  assert.equal((body.match(/^category: \|-$/gm) || []).length, 1)
  assert.match(body, /category: \|-\n  tag-one, tag-two\n/)
})

test('stable Stash metadata also emits one category for category and tag', async () => {
  const source = [
    '#!name=Stable metadata fixture',
    '#!category=Explicit category',
    '#!tag=tag-one, tag-two',
    '[Rule]',
    'DOMAIN,example.com,DIRECT',
  ].join('\n')
  const { body } = await convert(source, 'stash-stoverride', {}, 'surge-module', {}, { parser: stableParser })

  assert.equal((body.match(/^category: \|-$/gm) || []).length, 1)
  assert.match(body, /category: \|-\n  Explicit category\n/)
  assert.doesNotMatch(body, /tag-one|tag-two/)
})

test('Stash Map Local preserves exact status, escaped text, and remote URLs in executable echo arguments', async () => {
  const entries = [
    ['reject_array(404)', '[]', 'text', 404, 'application/json'],
    ['reject(503, "x")', 'x', 'text', 503, 'text/plain'],
    ['reject(204)', '', 'text', 204, 'text/plain'],
    ['response.body.mock("json", "a status-code=503 header=evil data-type=file b", 201)', 'a status-code=503 header=evil data-type=file b', 'text', 201, 'application/json'],
    ['response.body.mock("text", "first\\tsecond\\rthird\\r\\nend", 203)', 'first\tsecond\rthird\r\nend', 'text', 203, 'text/plain'],
    ['response.body.mock("json", `{"s":"a&b=c%20", "n":"quote\\""}`, 201)', '{"s":"a&b=c%20", "n":"quote\\""}', 'text', 201, 'application/json'],
    ['response.body.mock("text", "first\\nsecond\\\\end", 202)', 'first\nsecond\\end', 'text', 202, 'text/plain'],
    ['response.body.mock_file("png", "https://example.com/blank200.png?a=1&b=2", 206)', 'https://example.com/blank200.png?a=1&b=2', 'url', 206, 'image/png'],
  ]
  const source = entries.map(([action], i) => `${action.startsWith('response.') ? 'response' : 'request'} if \${url} ~= /mock${i}/ then ${action}`).join('\n')
  const { body, notifications } = await convert(source, 'stash-stoverride')
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
  const args = [...body.matchAll(/argument: \|-\n\s+([^\n]+)/g)].map(match => match[1])
  assert.equal(args.length, entries.length)
  const echo = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'echo-response.js'), 'utf8')
  for (let i = 0; i < entries.length; i++) {
    const [, value, kind, status, type] = entries[i]
    const decoded = new URLSearchParams(decodeURIComponent(args[i]))
    assert.equal(decoded.get(kind), value)
    assert.equal(decoded.get('status-code'), String(status))
    assert.equal(decoded.get('type'), type)
    let output
    vm.runInNewContext(echo, {
      $argument: args[i], $environment: { 'stash-version': 'test' },
      console: { log() {} }, $done: result => { output = result },
      $notification: { post() {} },
      $httpClient: { get: (options, callback) => {
        assert.equal(options.url, value)
        callback(null, { status: 200, headers: { 'content-type': type } }, 'remote-body')
      } },
    })
    for (let j = 0; j < 100 && !output; j++) await new Promise(resolve => setTimeout(resolve, 5))
    assert.equal(output?.response?.status, status)
    assert.equal(output.response.body, kind === 'url' ? 'remote-body' : value)
    assert.ok(Object.values(output.response.headers).some(header => header.startsWith(type)))
  }
})

test('Stash maps canonical Loon reject_dict, reject_array, and empty reject to native actions', async () => {
  const source = [
    'request if ${url} ~= /dict-200/i then reject_dict(200)',
    'request if ${url} ~= /array-200/i then reject_array(200)',
    'request if ${url} ~= /empty-200/i then reject(200)',
    'request if ${url} ~= /dict-404/i then reject_dict(404)',
    'response if ${url} ~= /space-200/i then response.body.mock("text", " ", 200)',
  ].join('\n')
  const { body, notifications } = await convert(source, 'stash-stoverride')
  assert.match(body, /- >-[\s\S]*dict-200 - reject-dict/)
  assert.match(body, /- >-[\s\S]*array-200 - reject-array/)
  assert.match(body, /- >-[\s\S]*empty-200 - reject-200/)
  assert.doesNotMatch(body, /match: \(\?i\)(?:dict-200|array-200|empty-200)/)
  // Non-200 and a real single-space body keep the exact echo-response path.
  assert.match(body, /match: \(\?i\)dict-404/)
  assert.match(body, /status-code%3D404/)
  assert.match(body, /match: \(\?i\)space-200/)
  assert.match(body, /text%3D%2520/)
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
})

test('Stash uses native reject only for exact empty text 404 mocks', async () => {
  const source = [
    'request if ${url} ~= /empty-404/ then reject(404)',
    'request if ${url} ~= /text-404/ then reject(404, "")',
    'response if ${url} ~= /space-404/ then response.body.mock("text", " ", 404)',
    'response if ${url} ~= /json-404/ then response.body.mock("json", "{}", 404)',
    'response if ${url} ~= /body-404/ then response.body.mock("text", "custom", 404)',
  ].join('\n')
  const { body, notifications } = await convert(source, 'stash-stoverride')
  assert.match(body, /empty-404 - reject\n/)
  assert.match(body, /text-404 - reject\n/)
  for (const name of ['space-404', 'json-404', 'body-404']) assert.ok(body.includes(`match: ${name}`))
  assert.equal((body.match(/argument: \|-/g) || []).length, 3)
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
})

test('real TestFlight source retains its sole body replacement and missing-policy notice', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'testflight_region_unlock.lpx'), 'utf8')
  for (const target of ['stash-stoverride', 'surge-module', 'shadowrocket-module']) {
    const { body, notifications } = await convert(source, target)
    assert.ok(body.includes('storefrontId'))
    assert.ok(body.includes('143441-19,29'))
    assert.doesNotMatch(JSON.stringify(notifications), /正则缺少|Loon v2:/)
    if (target === 'stash-stoverride') assert.match(JSON.stringify(notifications), /未指定策略/)
    if (target === 'stash-stoverride') assert.equal((body.match(/request-replace-regex/g) || []).length, 1)
    else assert.equal(sectionLines(body, 'Body Rewrite').length, 1)
  }
})

test('body regex arguments preserve commas, quotes, classes, escapes, and paired arrays', async () => {
  const patterns = [String.raw`/"a",/`, String.raw`/[/'",()|]+\/[\]a]/`, String.raw`/\[a\],\"x\"/i`]
  for (const regex of patterns) {
    const source = `request if \${url} ~= /install/ then request.body.replace(${regex}, "replacement")`
    for (const target of ['stash-stoverride', 'surge-module']) {
      const { body, notifications } = await convert(source, target)
      assert.ok(body.includes('replacement'), `${regex}: ${JSON.stringify(notifications)}`)
      assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
    }
  }
  const source = String.raw`request if ${'${url}'} ~= /install/ then request.body.replace([/"a",/, /[/'",()|]+/], ["one", "two"])`
  const { body, notifications } = await convert(source, 'stash-stoverride')
  assert.equal((body.match(/request-replace-regex/g) || []).length, 2)
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
})

test('real Tieba object argument retains its key and enables the downstream video option', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'tieba_remove_ads.lpx'), 'utf8')
  const stash = await convert(source, 'stash-stoverride')
  const argument = [...stash.body.matchAll(/argument: \|-\n\s+([^\n]+)/g)].map(match => match[1]).find(value => value.startsWith('per_filter_video_thread='))
  const options = Object.fromEntries(argument.split('&').map(item => {
    const [key, value] = item.split('=')
    return [key, value === 'true' ? true : value === 'false' ? false : value]
  }))
  assert.equal(options.per_filter_video_thread, true)
  assert.doesNotMatch(JSON.stringify(stash.notifications), /不支持以下内容/)
  for (const target of ['surge-module', 'shadowrocket-module']) {
    const { body } = await convert(source, target)
    assert.ok(body.includes('per_filter_video_thread="{{{per_filter_video_thread}}}"'))
  }
  const loon = await convert(source, 'loon-plugin')
  assert.ok(loon.body.includes('{${per_filter_video_thread}}'))
})

test('Stash encodes object defaults without changing literal string arguments', async () => {
  const source = [
    '[Argument]',
    'first=input, "a&b=c%20, d", tag=First',
    'second=input, "引号\\\"/空 格", tag=Second',
    '[Script]',
    'request if ${url} ~= /object/ then script("https://example.com/object.js", {${first}, ${second}})',
    'request if ${url} ~= /literal/ then script("https://example.com/literal.js", "first=literal&second=x")',
  ].join('\n')
  const { body, notifications } = await convert(source, 'stash-stoverride')
  const args = [...body.matchAll(/argument: \|-\n\s+([^\n]+)/g)].map(match => match[1])
  assert.equal(args[0], `first=${encodeURIComponent('a&b=c%20, d')}&second=${encodeURIComponent('引号"/空 格')}`)
  assert.equal(new URLSearchParams(args[0]).get('first'), 'a&b=c%20, d')
  assert.equal(args[1], 'first=literal&second=x')
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
})

test('legacy Loon object arguments become editable Stash parameters and JSON script arguments', async () => {
  const source = [
    '#!name=Legacy object arguments',
    '[Argument]',
    'removeTabMall = switch, true, tag = Remove mall tab, desc = Hide the mall tab',
    'removeTabService = switch, false, tag = Remove service tab, desc = Hide the service tab',
    '[Script]',
    'http-response ^https:\\/\\/example\\.com\\/config script-path=https://example.com/filter.js, requires-body=true, argument={removeTabMall,removeTabService}',
  ].join('\n')

  const { body, notifications } = await convert(source, 'stash-stoverride')
  assert.match(body, /arguments-version: 1/)
  assert.match(body, /arguments:\n  removeTabMall:\n    type: switch\n    title: 'Remove mall tab'\n    description: 'Hide the mall tab'\n    default: true/)
  assert.match(body, /removeTabService:\n    type: switch\n    title: 'Remove service tab'\n    description: 'Hide the service tab'\n    default: false/)
  assert.match(body, /argument: \|-\n        \{"removeTabMall":\$\{args\.removeTabMall\|json\},"removeTabService":\$\{args\.removeTabService\|json\}\}/)
  assert.doesNotMatch(body, /\{removeTabMall,removeTabService\}/)
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
})

test('Stash converts referenced Loon input and select parameters with typed defaults', async () => {
  const source = [
    '[Argument]',
    'region = select, CN, CN, US, tag = Region, desc = Choose a region',
    'keyword = input, "hello world", tag = Search keyword',
    '[Script]',
    'http-request ^https:\\/\\/example\\.com\\/search script-path=https://example.com/search.js, argument={region,keyword}',
  ].join('\n')
  const { body } = await convert(source, 'stash-stoverride')

  assert.match(body, /region:\n    type: select\n    title: 'Region'\n    description: 'Choose a region'\n    default: 'CN'\n    options:\n      - value: 'CN'\n      - value: 'US'/)
  assert.match(body, /keyword:\n    type: input\n    title: 'Search keyword'\n    default: 'hello world'/)
  assert.match(body, /argument: \|-\n        \{"region":\$\{args\.region\|json\},"keyword":\$\{args\.keyword\|json\}\}/)
})

test('legacy Loon object arguments use named module placeholders in Shadowrocket', async () => {
  const source = [
    '[Argument]',
    'removeTabMall = switch, true, tag = Remove mall tab',
    'removeTabService = switch, false, tag = Remove service tab',
    '[Script]',
    'http-response ^https:\\/\\/example\\.com\\/config script-path=https://example.com/filter.js, requires-body=true, argument={removeTabMall,removeTabService}',
  ].join('\n')

  const { body } = await convert(source, 'shadowrocket-module')
  assert.match(body, /argument="removeTabMall=\{\{\{removeTabMall\}\}\}&removeTabService=\{\{\{removeTabService\}\}\}"/)
  assert.doesNotMatch(body, /argument="?\{removeTabMall,removeTabService\}/)
})

test('real HTTPDNS source preserves all four top-level USER-AGENT and logical rules', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'block_httpdns.lpx'), 'utf8')
  const { body, notifications } = await convert(source, 'stash-stoverride')
  for (const agent of ['httpdns*', 'httpsdns*', 'Httpdns*', 'Httpsdns*']) assert.ok(body.includes(`USER-AGENT,${agent},REJECT`))
  assert.equal((body.match(/- USER-AGENT,/g) || []).length, 4)
  assert.equal((body.match(/- AND,/g) || []).length, 2)
  assert.doesNotMatch(JSON.stringify(notifications), /USER-AGENT/)
  const variant = await convert('[Rule]\nuser-agent,"Agent With Space*",REJECT', 'stash-stoverride')
  assert.ok(variant.body.includes('USER-AGENT,Agent With Space*,REJECT'))
})

test('real CosmosPodcast Loon plugin maps reject_dict and jq across every supported target', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'cosmospodcast_remove_ads.lpx'), 'utf8')
  const jqFragment = '.data |= map(select('

  const stash = await convert(source, 'stash-stoverride')
  assert.equal((stash.body.match(/- reject-dict/g) || []).length, 4)
  assert.ok(stash.body.includes(jqFragment) && stash.body.includes('DISCOVERY_HEADER') && stash.body.includes('DISCOVERY_BANNER'))
  assert.doesNotMatch(stash.body, /echoResponse/)
  assert.doesNotMatch(JSON.stringify(stash.notifications), /不支持以下内容/)

  for (const target of ['surge-module', 'shadowrocket-module']) {
    const { body, notifications } = await convert(source, target)
    const maps = sectionLines(body, 'Map Local')
    assert.equal(maps.length, 4)
    assert.ok(
      maps.every(
        line =>
          line.includes('data-type=text') &&
          line.includes('data="{}"') &&
          line.includes('status-code=200') &&
          line.includes('Content-Type:application/json')
      )
    )
    assert.equal(sectionLines(body, 'Body Rewrite').length, 1)
    assert.ok(body.includes(jqFragment))
    assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容/)
  }

  const loon = await convert(source, 'loon-plugin')
  assert.equal((loon.body.match(/then reject_dict\(200\)/g) || []).length, 4)
  assert.ok(loon.body.includes(jqFragment) && loon.body.includes('DISCOVERY_BANNER'))
  assert.doesNotMatch(JSON.stringify(loon.notifications), /不支持以下内容/)
})

test('failed multi-action rewrites roll back every intermediate output', async () => {
  const source = [
    'request if ${url} ~= /partial-map/ then reject_dict(200) | unknown()',
    'request if ${url} ~= /partial-url/ then redirect(302, "https://example.com/new") | unknown()',
    'response if ${url} ~= /partial-body/ then response.json.delete("ad") | response.header.set("X-Test", "yes") | unknown()',
    'request if ${url} ~= /kept/ then redirect(302, "https://example.com/kept")',
  ].join('\n')
  for (const target of ['surge-module', 'shadowrocket-module', 'stash-stoverride']) {
    const { body, notifications } = await convert(source, target)
    assert.doesNotMatch(body, /partial-map|partial-url|partial-body/)
    assert.match(body, /example.com\/kept/)
    assert.match(JSON.stringify(notifications), /暂不支持 Loon v2 Action：unknown/)
  }
})

test('Stash rejects control characters in body replacements without aborting later rules', async () => {
  for (const control of ['\\t', '\\r', '\\r\\n']) {
    const { body, notifications } = await convert([
      `response if \${url} ~= /bad-control/ then response.body.replace(/old/, "first${control}second")`,
      'request if ${url} ~= /kept/ then redirect(302, "https://example.com/kept")',
    ].join('\n'), 'stash-stoverride')
    assert.doesNotMatch(body, /bad-control/)
    assert.match(body, /example.com\/kept/)
    assert.match(JSON.stringify(notifications), /包含空白/)
    assert.doesNotMatch(JSON.stringify(notifications), /JSON|SyntaxError/)
  }
})

test('Stash adapter failure rolls back mocks already converted from the same line', async () => {
  const { body, notifications } = await convert([
    'request if ${url} ~= /partial-adapter/ then reject(201, "ok") | reject_img(404)',
    'response if ${url} ~= /partial-base64/ then response.header.add("X-Test", "yes") | response.body.mock("png", "YWJj", 200, true)',
    'request if ${url} ~= /kept/ then redirect(302, "https://example.com/kept")',
  ].join('\n'), 'stash-stoverride')
  assert.doesNotMatch(body, /partial-adapter|partial-base64|echoResponse|X-Test/)
  assert.match(body, /example.com\/kept/)
  assert.match(JSON.stringify(notifications), /非 200 状态码/)
  assert.match(JSON.stringify(notifications), /Base64/)
})

test('Stash keeps commented intermediate mocks disabled and preserves their source notes', async () => {
  const source = '#request if ${url} ~= /disabled-mock/ then reject(404, "off")\n# retained note\nrequest if ${url} ~= /enabled-mock/ then reject(201, "on")'
  const { body } = await convert(source, 'stash-stoverride')
  assert.match(body, /# retained note/)
  assert.match(body, /#\s+- match: disabled-mock/)
  assert.match(body, /\n    - match: enabled-mock/)
  const removed = await convert(source, 'stash-stoverride', {}, 'loon-plugin', { del: 'true' })
  assert.doesNotMatch(removed.body, /disabled-mock/)
})

test('Stash keeps real Rewrite and trigger limitations explicit', async () => {
  const { body, notifications } = await convert([
    'request if ${url} ~= /bad-gif/ then reject_img(404)',
    'response if ${url} ~= /bad-base64/ then response.body.mock("png", "YWJj", 200, true)',
    'response if ${url} ~= /bad-file/ then response.body.mock_file("json", "local.json", 200)',
    'response if ${url} ~= /bad-condition/ && ${response.status} == 200 then response.json.delete("ad")',
    'response if ${url} ~= /bad-space/ then response.body.replace(/old/, "two words")',
    'network-changed then script("https://example.com/event.js")',
    'request if ${url} ~= /good-gif/ then reject_img(200)',
  ].join('\n'), 'stash-stoverride')
  assert.doesNotMatch(body, /bad-gif|bad-base64|bad-file|bad-condition|bad-space|event.js/)
  assert.match(body, /good-gif - reject-img/)
  const text = JSON.stringify(notifications)
  assert.match(text, /非 200 状态码/)
  assert.match(text, /Base64/)
  assert.match(text, /本地 Map Local/)
  assert.match(text, /包含空白/)
  assert.match(text, /无法等价转换|只转换单一/)
  assert.match(text, /Stash 不支持该触发器/)
})

test('legacy Surge Script converts to native Loon v2 Script syntax', async () => {
  const { body, notifications } = await convert(
    [
      '#!name=Legacy script',
      '#!arguments=region:CN,enabled:true',
      '[Script]',
      'api = type=http-request, pattern=^https?:\\/\\/example\\.com\\/api, script-path=https://example.com/a.js, timeout=15, requires-body=true, argument=region={{{region}}}, enabled={{{enabled}}}',
    ].join('\n'),
    'loon-plugin',
    {},
    'surge-module'
  )
  const scripts = sectionLines(body, 'Script')
  assert.equal(scripts.length, 1)
  assert.match(scripts[0], /^request if /)
  assert.ok(body.includes('script("https://example.com/a.js"'))
  assert.ok(body.includes('{$' + '{region}}'))
  assert.ok(body.includes('with tag="api", timeout=15, enable=$' + '{enabled}, requires_body=true'))
  assert.ok(!body.includes('script-path=https://example.com/a.js'))
  assert.doesNotMatch(JSON.stringify(notifications), /Loon v2.*失败|无法转换/)
})

test('Loon dynamic enable uses an explicit Surge module toggle convention', async () => {
  const { body, notifications } = await convert(
    [
      '#!name=Dynamic enable',
      '[Argument]',
      'UnblockURLinWeChat_script=switch, false, true, tag=微信外链脚本, desc=控制微信外链脚本是否启用',
      'MainTabFilter=switch, true, false, tag=微博顶部脚本, desc=控制微博顶部脚本是否启用',
      '[Script]',
      'response if ${url} ~= /^https:\\/\\/(?:weixin110\\.qq|security\\.wechat)\\/cgi-bin\\/mmspamsupport-bin\\/newredirectconfirmcgi\\?/i then script("https://kelee.one/Resource/JavaScript/Weixin/Weixin_external_links_unlock.js") with enable=${UnblockURLinWeChat_script}, tag="[微信]外部链接解锁", requires_body=true',
      'response if ${url} ~= /^https:\\/\\/m?api\\.weibo\\.c(n|om)\\/2\\/groups\\/allgroups\\/v2\\?/i then script("https://raw.githubusercontent.com/fmz200/wool_scripts/main/Scripts/weibo/weibo_ads.js") with enable=${MainTabFilter}, tag="[微博]顶部Tab页分组", timeout=60, requires_body=true',
    ].join('\n'),
    'surge-module'
  )

  assert.ok(body.includes('#!arguments=UnblockURLinWeChat_script:#,MainTabFilter:""\n'))
  assert.match(body, /UnblockURLinWeChat_script: 微信外链脚本\\n控制微信外链脚本是否启用\\n可选值: 留空启用, # 禁用/)
  assert.match(body, /MainTabFilter: 微博顶部脚本\\n控制微博顶部脚本是否启用\\n可选值: 留空启用, # 禁用/)
  assert.ok(body.includes('{{{UnblockURLinWeChat_script}}}[微信]外部链接解锁 = type=http-response'))
  assert.ok(body.includes('{{{MainTabFilter}}}[微博]顶部Tab页分组 = type=http-response'))
  assert.ok(!body.includes('enable={{{UnblockURLinWeChat_script}}}'))
  assert.ok(!body.includes('enable={{{MainTabFilter}}}'))
  assert.match(JSON.stringify(notifications), /跨目标转换提示/)

  const sourceDefaultsApplied = body
    .replaceAll('{{{UnblockURLinWeChat_script}}}', '#')
    .replaceAll('{{{MainTabFilter}}}', '')
  assert.ok(sourceDefaultsApplied.includes('#[微信]外部链接解锁 = type=http-response'))
  assert.ok(sourceDefaultsApplied.includes('[微博]顶部Tab页分组 = type=http-response'))
})

test('legacy QX body Script converts to a native Loon v2 response Script', async () => {
  const { body } = await convert(
    '^https?:\\/\\/example\\.com\\/api url script-response-body https://example.com/response.js',
    'loon-plugin',
    {},
    'qx-rewrite'
  )
  assert.ok(body.includes('response if $' + '{url} ~= /^https?:\\/\\/example\\.com\\/api/i'))
  assert.ok(body.includes('script("https://example.com/response.js")'))
  assert.ok(!body.includes('script-path=https://example.com/response.js'))
})

test('native Loon v2 Script accepts name, timeout, and argument edits', async () => {
  const source = [
    '#!arguments=region:CN,enabled:true,unused:drop',
    'request if ${url} ~= /\\/api/ then script("https://example.com/a.js", {${region}}) with tag="api", timeout=10, enable=${enabled}',
  ].join('\n')
  const { body } = await convert(
    source,
    'loon-plugin',
    {},
    'loon-plugin',
    { njsnametarget: 'api', njsname: 'renamed', timeoutt: 'api', timeoutv: '25', arg: 'api', argv: '"region=US"' }
  )
  assert.ok(body.includes('script("https://example.com/a.js", "region=US")'))
  assert.ok(body.includes('tag="renamed", timeout=25, enable=$' + '{enabled}'))
  assert.match(body, /\[Argument\][\s\S]*enabled=switch/)
  assert.doesNotMatch(body, /region=input/)
  assert.doesNotMatch(body, /unused=/)

  const preserved = await convert(source, 'loon-plugin', {}, 'loon-plugin', {
    njsnametarget: 'api',
    njsname: 'renamed',
  })
  assert.match(preserved.body, /\[Argument\][\s\S]*region=input/)
  assert.match(preserved.body, /\[Argument\][\s\S]*enabled=switch/)
  assert.doesNotMatch(preserved.body, /unused=/)
})

test('del=true removes commented Rewrite entries without reattaching them as marks', async () => {
  const source = [
    '#!name=delete commented rewrite',
    '[Rewrite]',
    '#https://example.com/disabled url reject',
    'https://example.com/enabled url reject',
  ].join('\n')
  const preserved = await convert(source, 'surge-module', {}, 'surge-module')
  assert.match(preserved.body, /example\.com\/disabled/)

  const { body } = await convert(source, 'surge-module', {}, 'surge-module', { del: 'true' })
  assert.doesNotMatch(body, /example\.com\/disabled/)
  assert.match(body, /example\.com\/enabled - reject/)
})

test('del=true removes commented Script entries without reattaching them as marks', async () => {
  const { body } = await convert(
    [
      '#!name=delete commented script',
      '[Script]',
      '#disabled = type=http-request, pattern=disabled.example, script-path=https://example.com/disabled.js',
      'enabled = type=http-request, pattern=enabled.example, script-path=https://example.com/enabled.js',
    ].join('\n'),
    'loon-plugin',
    {},
    'surge-module',
    { del: 'true' }
  )
  assert.doesNotMatch(body, /disabled\.js|disabled\.example/)
  assert.match(body, /enabled\.js/)
})

test('x-filtered Rewrite and Script entries remain commented in Loon preview until del=true', async () => {
  const source = [
    '#!name=filter preview',
    '[Rewrite]',
    'response if \${url} ~= /\\/settings/ then response.body.mock("text", "https://example.com/v0.6.0/disabled")',
    '[Script]',
    'http-response ^https:\\/\\/example\\.com\\/api requires-body=1, script-path=https://example.com/v0.6.0/disabled.js',
  ].join('\n')

  const preserved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: '0.6.0' })
  assert.match(preserved.body, /#response if .*v0\.6\.0\/disabled/)
  assert.match(preserved.body, /#response if .*script\("https:\/\/example\.com\/v0\.6\.0\/disabled\.js"/)
  assert.match(JSON.stringify(preserved.notifications), /已根据关键词排除以下内容/)

  const removed = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: '0.6.0', del: 'true' })
  assert.doesNotMatch(removed.body, /v0\.6\.0\/disabled/)
  assert.match(JSON.stringify(removed.notifications), /已根据关键词排除以下内容/)
})

test('Notify keeps force-on, force-off, and follow-link modes distinct', async () => {
  const source = [
    '#!name=notify mode',
    '[Rewrite]',
    'response if \${url} ~= /v0.6.0/ then response.body.mock("text", "https://example.com/v0.6.0")',
  ].join('\n')
  const query = { x: 'v0.6.0', noNtf: 'true' }

  const forcedOn = await convert(source, 'surge-module', {}, 'loon-plugin', query, { argument: 'Notify=开启' })
  assert.equal(forcedOn.notifications.length, 1)

  const forcedOff = await convert(source, 'surge-module', {}, 'loon-plugin', { ...query, noNtf: 'false' }, { argument: 'Notify=关闭通知' })
  assert.equal(forcedOff.notifications.length, 0)

  const followLink = await convert(source, 'surge-module', {}, 'loon-plugin', query, { argument: 'Notify=跟随链接' })
  assert.equal(followLink.notifications.length, 0)

  const followLinkDefault = await convert(source, 'surge-module', {}, 'loon-plugin', { x: 'v0.6.0' }, { argument: 'Notify=跟随链接' })
  assert.equal(followLinkDefault.notifications.length, 1)

  const followLinkOn = await convert(source, 'surge-module', {}, 'loon-plugin', { ...query, noNtf: 'false' }, { argument: 'Notify=跟随链接' })
  assert.equal(followLinkOn.notifications.length, 1)

  const storedOff = await convert(source, 'surge-module', {}, 'loon-plugin', { ...query, noNtf: 'false' }, { store: { ScriptHub通知: '关闭' } })
  assert.equal(storedOff.notifications.length, 0)
})

test('Rewrite notification modes suppress source 404 notices consistently', async () => {
  const runtime = { sourceUrl: 'https://example.com/missing.sgmodule', httpStatus: 404 }

  const forcedOff = await convert('', 'surge-module', {}, 'surge-module', { noNtf: 'true' }, { ...runtime, argument: 'Notify=关闭通知' })
  assert.equal(forcedOff.notifications.length, 0)

  const forcedOn = await convert('', 'surge-module', {}, 'surge-module', { noNtf: 'true' }, { ...runtime, argument: 'Notify=开启通知' })
  assert.equal(forcedOn.notifications.length, 1)

  const followLink = await convert('', 'surge-module', {}, 'surge-module', {}, { ...runtime, argument: 'Notify=跟随链接' })
  assert.equal(followLink.notifications.length, 1)
})

test('del toggles commented Body Rewrite entries consistently', async () => {
  const source = [
    '#!name=delete commented body rewrite',
    '[Body Rewrite]',
    '#http-response ^disabled url reject',
    'http-response ^enabled url reject',
  ].join('\n')

  const preserved = await convert(source, 'surge-module', {}, 'surge-module')
  assert.match(preserved.body, /#http-response \^disabled url reject/)
  assert.match(preserved.body, /http-response \^enabled url reject/)

  const filtered = await convert(source, 'surge-module', {}, 'surge-module', { x: 'enabled' })
  assert.match(filtered.body, /#http-response \^enabled url reject/)

  const removed = await convert(source, 'surge-module', {}, 'surge-module', { del: 'true' })
  assert.doesNotMatch(removed.body, /disabled/)
  assert.match(removed.body, /http-response \^enabled url reject/)

  const loon = await convert(source, 'loon-plugin', {}, 'loon-plugin')
  assert.match(loon.body, /disabled/)
  const loonRemoved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { del: 'true' })
  assert.doesNotMatch(loonRemoved.body, /disabled/)
})

test('QX JSON-JQ comments stay valid or are removed without emitting a bare Surge action', async () => {
  const source = [
    '#!name=json jq comment handling',
    '^https:\\/\\/example\\.com\\/active url jsonjq-response-body .data.active = true',
    '#^https:\\/\\/example\\.com\\/disabled url jsonjq-response-body .data.disabled = true',
    '^https:\\/\\/example\\.com\\/active-two url jsonjq-response-body .data.other = true',
  ].join('\n')

  const preserved = await convert(source, 'surge-module', {}, 'qx-rewrite', { jqEnabled: 'true' })
  assert.ok(preserved.body.includes("#http-response-jq ^https:\\/\\/example\\.com\\/disabled "))
  assert.doesNotMatch(preserved.body, /http-response-jq #/)
  assert.doesNotMatch(preserved.body, /^http-response-jq\s*$/m)

  const removed = await convert(source, 'surge-module', {}, 'qx-rewrite', {
    del: 'true',
    jqEnabled: 'true',
  })
  assert.doesNotMatch(removed.body, /disabled/)
  assert.equal((removed.body.match(/^http-response-jq\s+/gm) || []).length, 2)
  assert.doesNotMatch(removed.body, /^http-response-jq\s*$/m)
})

test('commented native Loon v2 Rewrite stays independent from the next rule', async () => {
  const source = [
    '#!name=delete commented native rewrite',
    '[Rewrite]',
    '#response if ${url} ~= /disabled/ then response.body.mock("text", "off")',
    'response if ${url} ~= /enabled/ then response.body.mock("text", "on")',
  ].join('\n')

  const surge = await convert(source, 'surge-module')
  assert.equal((surge.body.match(/disabled/g) || []).length, 1)
  assert.match(surge.body, /#disabled data-type/)
  assert.doesNotMatch(surge.body, /#response if .*disabled/)

  const surgeRemoved = await convert(source, 'surge-module', {}, 'loon-plugin', { del: 'true' })
  assert.doesNotMatch(surgeRemoved.body, /disabled/)

  const loon = await convert(source, 'loon-plugin')
  assert.equal((loon.body.match(/disabled/g) || []).length, 1)
  assert.match(loon.body, /#response if .*disabled/)

  const loonRemoved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { del: 'true' })
  assert.doesNotMatch(loonRemoved.body, /disabled/)
})

test('Loon v2 response maps to Surge without guessing body buffering', async () => {
  const { body } = await convert(
    [
      'tab=switch, false, true, tag=移除创建按钮',
      'useractivity=switch, true, false, tag=启用接力',
      'response if ${url} ~= /\\/api\\/v1\\/data/i then script("https://example.com/a.js", {${tab}, ${useractivity}}) with requires_body=true, binary_body_mode=true, timeout=12',
    ].join('\n'),
    'surge-module'
  )
  assert.match(body, /type=http-response/)
  assert.match(body, /requires-body=true/)
  assert.match(body, /binary-body-mode=true/)
  assert.match(body, /timeout=12/)
  assert.match(body, /argument=tab="\{\{\{tab\}\}\}"&useractivity="\{\{\{useractivity\}\}\}"/)
  assert.doesNotMatch(body, /\{\{\{\{\{/)
  assert.doesNotMatch(body, /engine=webview/)
})

test('Loon v2 malformed Boolean placeholder is rejected by the parser', async () => {
  const malformedValue = '${' + ' '.repeat(20000) + 'x}y'
  const { notifications } = await convert(
    'response if ${url} ~= /\\/api\\/v1\\/data/i then script("https://example.com/a.js") with requires_body=' + malformedValue,
    'surge-module'
  )
  assert.match(JSON.stringify(notifications), /requires_body 必须是 Boolean/)
})

test('Loon v2 response maps to Shadowrocket without Surge-only engine', async () => {
  const { body } = await convert(
    'response if ${url} ~= /\\/api\\/v1\\/data/i then script("https://example.com/a.js") with requires_body=true, binary_body_mode=true',
    'shadowrocket-module'
  )
  assert.match(body, /type=http-response/)
  assert.match(body, /requires-body=true/)
  assert.match(body, /binary-body-mode=true/)
  assert.doesNotMatch(body, /engine=/)
})

test('Loon v2 response maps to a Loon plugin', async () => {
  const { body } = await convert(
    'response if ${url} == "https://example.com/data" then script("https://example.com/a.js", {${region}, ${level}}) with tag="wallet", requires_body=true, binary_body_mode=true, img_url="https://example.com/icon.png"',
    'loon-plugin'
  )
  assert.match(body, /\[Script\]/)
  assert.match(body, /response if \$\{url\} == "https:\/\/example\.com\/data"/)
  assert.match(body, /script\("https:\/\/example\.com\/a\.js", \{\$\{region\}, \$\{level\}\}\)/)
  assert.match(body, /requires_body=true/)
  assert.match(body, /binary_body_mode=true/)
  assert.match(body, /tag="wallet"/)
  assert.match(body, /img_url="https:\/\/example\.com\/icon\.png"/)
})

test('Loon keeps v2 compound conditions when Loon is the target', async () => {
  const { body, notifications } = await convert(
    'response if ${url} ~= /\\/api\\/v1/i && ${response.status} == 200 && ${response.header[\'Content-Type\']} ~= /application\\/json/i then script("https://example.com/a.js") with requires_body=true, binary_body_mode=true',
    'loon-plugin'
  )
  assert.ok(body.includes("response if ${url} ~= /\\/api\\/v1/i && ${response.status} == 200"))
  assert.ok(body.includes("${response.header['Content-Type']} ~= /application\\/json/i"))
  assert.match(body, /requires_body=true, binary_body_mode=true/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法等价转换|不支持以下内容/)
})

test('Loon v2 response maps to Stash and Generic maps to a tile', async () => {
  const { body } = await convert(
    [
      'response if ${url} ~= /\\/api\\/v1\\/data/i then script("https://example.com/a.js") with requires_body=true, binary_body_mode=true, timeout=9',
      'generic then script("https://example.com/tile.js", "hello") with tag="Tile", timeout=15, img_url="https://example.com/icon.png"',
    ].join('\n'),
    'stash-stoverride'
  )
  assert.ok(body.includes('- match: (?i)\\/api\\/v1\\/data'))
  assert.match(body, /require-body: true/)
  assert.match(body, /binary-mode: true/)
  assert.match(body, /- name: "Tile_\d+"/)
  assert.match(body, /icon: "https:\/\/example\.com\/icon\.png"/)
  assert.match(body, /providers:/)
})

test('Loon removes arguments only when their excluded Script is deleted', async () => {
  const source = [
    '#!name=script argument pruning',
    '#!arguments=removed:old,kept:new,unused:drop',
    '[Script]',
    'removed = type=http-request, pattern=removed.example, script-path=https://example.com/removed.js, argument=removed={{{removed}}}',
    'kept = type=http-request, pattern=kept.example, script-path=https://example.com/kept.js, argument=kept={{{kept}}}',
  ].join('\n')

  const preserved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'removed.js' })
  assert.match(preserved.body, /#request if .*removed\.js/)
  assert.match(preserved.body, /\n#removed=input,[^\n]*/)
  assert.match(preserved.body, /\nkept=input,[^\n]*/)
  assert.doesNotMatch(preserved.body, /\n#kept=input,/)
  assert.doesNotMatch(preserved.body, /unused=/)

  const deleted = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'removed.js', del: 'true' })
  assert.doesNotMatch(deleted.body, /removed\.js/)
  assert.doesNotMatch(deleted.body, /removed=input/)
  assert.match(deleted.body, /kept=input/)
  assert.doesNotMatch(deleted.body, /unused=/)
})

test('excluded Argument declarations stay available until del=true removes their Script', async () => {
  const source = [
    '#!name=argument declaration pruning',
    '[Argument]',
    'removed=input,old,tag=removed, desc=removed',
    'kept=input,new,tag=kept, desc=kept',
    '[Script]',
    'removed = type=http-request, pattern=removed.example, script-path=https://example.com/removed.js, argument=removed={{{removed}}}',
    'kept = type=http-request, pattern=kept.example, script-path=https://example.com/kept.js, argument=kept={{{kept}}}',
  ].join('\n')

  const preserved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'removed' })
  assert.match(preserved.body, /\n#removed=input,"old"/)
  assert.match(preserved.body, /#request if .*removed\.js/)

  const deleted = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'removed', del: 'true' })
  assert.doesNotMatch(deleted.body, /removed=input/)
  assert.doesNotMatch(deleted.body, /removed\.js/)
  assert.match(deleted.body, /kept=input,"new"/)
})

test('active Scripts keep a shared excluded argument enabled', async () => {
  const source = [
    '#!name=shared argument state',
    '[Argument]',
    'shared=input,old,tag=shared, desc=shared',
    '[Script]',
    'removed = type=http-request, pattern=removed.example, script-path=https://example.com/removed.js, argument=shared={{{shared}}}',
    'kept = type=http-request, pattern=kept.example, script-path=https://example.com/kept.js, argument=shared={{{shared}}}',
  ].join('\n')

  const { body } = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'removed' })
  assert.match(body, /\nshared=input,"old"/)
  assert.doesNotMatch(body, /\n#shared=input,/)
})

test('an explicitly excluded Argument stays commented when its Script is active', async () => {
  const source = [
    '#!name=argument-only filter',
    '[Argument]',
    'shared=input,old,tag=manual-only, desc=manual-only',
    '[Script]',
    'kept = type=http-request, pattern=kept.example, script-path=https://example.com/kept.js, argument=shared={{{shared}}}',
  ].join('\n')

  const preserved = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'manual-only' })
  assert.match(preserved.body, /\n#shared=input,"old"/)
  assert.match(preserved.body, /request if .*kept\.js/)

  const deleted = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'manual-only', del: 'true' })
  assert.doesNotMatch(deleted.body, /shared=input/)
  assert.match(deleted.body, /request if .*kept\.js/)
})

test('argument filtering preserves legacy and pre-commented declarations', async () => {
  const source = [
    '#!name=argument declaration variants',
    '#!arguments=legacy:manual-only',
    '[Argument]',
    '#pre=input,old,tag=pre-commented, desc=pre-commented',
    '[Script]',
    'legacy = type=http-request, pattern=legacy.example, script-path=https://example.com/legacy.js, argument=legacy={{{legacy}}}',
    'pre = type=http-request, pattern=pre.example, script-path=https://example.com/pre.js, argument=pre={{{pre}}}',
  ].join('\n')

  const { body } = await convert(source, 'loon-plugin', {}, 'loon-plugin', { x: 'manual-only' })
  assert.match(body, /\n#legacy=input,"manual-only"/)
  assert.match(body, /\n#pre=input,"old"/)
  assert.match(body, /request if .*legacy\.js/)
  assert.match(body, /request if .*pre\.js/)
})

test('keep selectors restore pre-commented arguments without corrupting metadata', async () => {
  const source = [
    '#!name=argument keep selector',
    '#!arguments=legacy:keep-me',
    '[Argument]',
    '#pre=input,old,tag=keep-me, desc=keep-me',
    '[Script]',
    'legacy = type=http-request, pattern=legacy.example, script-path=https://example.com/legacy.js, argument=legacy={{{legacy}}}',
    'kept = type=http-request, pattern=kept.example, script-path=https://example.com/kept.js, argument=pre={{{pre}}}',
  ].join('\n')

  const { body } = await convert(source, 'loon-plugin', {}, 'loon-plugin', { y: 'keep-me' })
  assert.match(body, /(^|\n)legacy=input,"keep-me"/)
  assert.match(body, /(^|\n)pre=input,"old"/)
  assert.doesNotMatch(body, /(^|\n)#pre=input,"old"/)
  assert.match(body, /request if .*kept\.js/)
  assert.doesNotMatch(body, /(^|\n)#request if .*kept\.js/)
})

test('empty keyword selectors do not filter every line', async () => {
  const source = ['#!name=empty selector', '[Rule]', 'DOMAIN,example.com,DIRECT'].join('\n')

  const { body } = await convert(source, 'surge-module', {}, 'surge-module', { x: '', y: '' })
  assert.match(body, /DOMAIN,example\.com,DIRECT/)
  assert.doesNotMatch(body, /#DOMAIN,example\.com,DIRECT/)
})

test('Loon 3.5.3 DOMAIN-WILDCARD rules are preserved for Loon and Surge targets', async () => {
  const source = [
    '#!name=domain wildcard',
    '[Rule]',
    'DOMAIN-WILDCARD,*.example.com,DIRECT',
    'DOMAIN-WILDCARD,api?.example.com,REJECT',
    'DOMAIN-WILDCARD,node[0-9].example.com,DIRECT',
  ].join('\n')

  const loon = await convert(source, 'loon-plugin')
  assert.match(loon.body, /DOMAIN-WILDCARD,\*\.example\.com,DIRECT/)
  assert.match(loon.body, /DOMAIN-WILDCARD,api\?\.example\.com,REJECT/)
  assert.match(loon.body, /DOMAIN-WILDCARD,node\[0-9\]\.example\.com,DIRECT/)
  assert.doesNotMatch(JSON.stringify(loon.notifications), /不支持以下内容|DOMAIN-WILDCARD/)

  const surge = await convert(source, 'surge-module')
  assert.match(surge.body, /DOMAIN-WILDCARD,\*\.example\.com,DIRECT/)
  assert.match(surge.body, /DOMAIN-WILDCARD,api\?\.example\.com,REJECT/)
  assert.match(surge.body, /DOMAIN-WILDCARD,node\[0-9\]\.example\.com,DIRECT/)
  assert.doesNotMatch(JSON.stringify(surge.notifications), /不支持以下内容|DOMAIN-WILDCARD/)

  for (const target of ['shadowrocket-module', 'stash-stoverride']) {
    const unsupported = await convert(source, target)
    assert.doesNotMatch(unsupported.body, /DOMAIN-WILDCARD/)
    assert.match(JSON.stringify(unsupported.notifications), new RegExp(`${target.split('-')[0]}不支持以下内容`))
    assert.match(JSON.stringify(unsupported.notifications), /DOMAIN-WILDCARD/)
  }
})

test('Loon Mac process rules are preserved only when the Loon Mac UA is present', async () => {
  const source = [
    'PROCESS-NAME,Xcode,DIRECT',
    'AND,((PROCESS-NAME,*Helper*),(DOMAIN-SUFFIX,example.com)),PROXY',
    'DOMAIN-SUFFIX,example.com,DIRECT',
  ].join('\n')
  const macHeaders = { 'User-Agent': 'Loon/991 CFNetwork/3896.100.1.1.1 Darwin/27.0.0 Platform/macOS' }
  const iosHeaders = { 'User-Agent': 'Loon/991 CFNetwork/3896.100.1.1.1 Darwin/27.0.0' }

  const mac = await convert(source, 'loon-rule-set', {}, 'rule-set', {}, { parser: ruleParser, requestHeaders: macHeaders })
  assert.match(mac.body, /#不支持的规则数量:0/)
  assert.match(mac.body, /PROCESS-NAME,Xcode(?:\n|$)/)
  assert.match(mac.body, /AND,\(\(PROCESS-NAME,\*Helper\*\),\(DOMAIN-SUFFIX,example\.com\)\),PROXY/)

  const genericMac = await convert(source, 'rule-set', {}, 'rule-set', {}, { parser: ruleParser, requestHeaders: macHeaders })
  assert.match(genericMac.body, /PROCESS-NAME,Xcode(?:\n|$)/)

  const ios = await convert(source, 'loon-rule-set', {}, 'rule-set', {}, { parser: ruleParser, requestHeaders: iosHeaders })
  const iosActiveRules = ios.body.slice(ios.body.indexOf('#-----------------以下为解析后的规则-----------------#'))
  assert.match(ios.body, /#不支持的规则数量:2/)
  assert.match(ios.body, /#PROCESS-NAME,Xcode,DIRECT(?:\n|$)/)
  assert.match(ios.body, /#AND,\(\(PROCESS-NAME,\*Helper\*\),\(DOMAIN-SUFFIX,example\.com\)\),PROXY/)
  assert.doesNotMatch(iosActiveRules, /PROCESS-NAME|AND,\(\(PROCESS-NAME/)

  const plugin = await convert([
    '#!name=Loon Mac process rules',
    '[Rule]',
    'PROCESS-NAME,Xcode,DIRECT',
    'AND,((PROCESS-NAME,*Helper*),(DOMAIN-SUFFIX,example.com)),PROXY',
  ].join('\n'), 'loon-plugin')
  assert.match(plugin.body, /PROCESS-NAME,Xcode,DIRECT/)
  assert.match(plugin.body, /AND,\(\(PROCESS-NAME,\*Helper\*\),\(DOMAIN-SUFFIX,example\.com\)\),PROXY/)
  assert.doesNotMatch(JSON.stringify(plugin.notifications), /Loon不支持以下内容/)

  const surge = await convert([
    '#!name=Loon Mac process rules',
    '[Rule]',
    'PROCESS-NAME,Xcode,DIRECT',
  ].join('\n'), 'surge-module')
  assert.match(surge.body, /PROCESS-NAME,Xcode,DIRECT/)
  assert.doesNotMatch(JSON.stringify(surge.notifications), /surge不支持以下内容|PROCESS-NAME,Xcode,DIRECT/)
})

test('rule-set empty keyword selectors do not filter every rule', async () => {
  const source = 'example.com\napi.example.com'

  const { body } = await convert(source, 'surge-rule-set', {}, 'rule-set', { x: '', y: '' }, { parser: ruleParser })
  assert.match(body, /DOMAIN,example\.com/)
  assert.match(body, /DOMAIN,api\.example\.com/)
  assert.doesNotMatch(body, /;#DOMAIN,example\.com/)
  assert.doesNotMatch(body, /;#DOMAIN,api\.example\.com/)
})

test('Beta keeps equivalent Clash logical rules in Loon rule sets', async () => {
  const source = 'AND,((DOMAIN-SUFFIX,bc.googleusercontent.com),(DST-PORT,7100),(NETWORK,UDP))'
  const { body } = await convert(source, 'loon-rule-set', {}, 'rule-set', {}, { parser: ruleParser })
  const { body: surgeBody } = await convert(source, 'surge-rule-set', {}, 'rule-set', {}, { parser: ruleParser })

  assert.match(body, /#规则数量:1/)
  assert.match(body, /#不支持的规则数量:0/)
  assert.match(body, /AND,\(\(DOMAIN-SUFFIX,bc\.googleusercontent\.com\),\(DEST-PORT,7100\),\(PROTOCOL,UDP\)\)/)
  assert.match(surgeBody, /AND,\(\(DOMAIN-SUFFIX,bc\.googleusercontent\.com\),\(DST-PORT,7100\),\(NETWORK,UDP\)\)/)
})

test('rule-set notification modes suppress source 404 notices consistently', async () => {
  const runtime = { parser: ruleParser, sourceUrl: 'https://example.com/missing.list', httpStatus: 404 }

  const forcedOff = await convert('', 'surge-rule-set', {}, 'rule-set', { noNtf: 'true' }, { ...runtime, argument: 'Notify=关闭通知' })
  assert.equal(forcedOff.notifications.length, 0)

  const forcedOn = await convert('', 'surge-rule-set', {}, 'rule-set', { noNtf: 'true' }, { ...runtime, argument: 'Notify=开启通知' })
  assert.equal(forcedOn.notifications.length, 1)

  const followLink = await convert('', 'surge-rule-set', {}, 'rule-set', {}, { ...runtime, argument: 'Notify=跟随链接' })
  assert.equal(followLink.notifications.length, 1)
})

test('Loon v2 cron preserves dynamic cron and timeout parameters', async () => {
  const { body } = await convert(
    'cron ${cron_expr} then script("https://example.com/cron.js") with timeout=${timeout_seconds}, enable=${cron_enabled}',
    'surge-module'
  )
  assert.match(body, /type=cron/)
  assert.match(body, /cronexp="\{\{\{cron_expr\}\}\}"/)
  assert.match(body, /timeout=\{\{\{timeout_seconds\}\}\}/)
  assert.match(body, /\{\{\{cron_enabled\}\}\}/)
})

test('Loon argument options are preserved in Surge arguments-desc', async () => {
  const { body } = await convert(
    [
      'blockUpload=switch, false, true, tag=隐藏上传按钮, desc=用于隐藏YouTube底栏的上传按钮',
      'captionLang=select, zh-Hans, zh-Hant, tag=字幕语言, desc=字幕语言',
    ].join('\n'),
    'surge-module'
  )
  assert.match(body, /#!arguments=blockUpload:false,captionLang:zh-Hans/)
  assert.match(body, /blockUpload: 隐藏上传按钮\\n用于隐藏YouTube底栏的上传按钮\\n可选值: false, true/)
  assert.match(body, /captionLang: 字幕语言\\n字幕语言\\n可选值: zh-Hans, zh-Hant/)
})

test('Loon legacy object arguments serialize as named Surge module parameters', async () => {
  const source = [
    '#!name=legacy object arguments',
    '[Argument]',
    'removeA = switch, true, tag=Remove A',
    'removeB = switch, false, tag=Remove B',
    'removeC = switch, true, tag=Remove C',
    '[Script]',
    'http-response ^https?://example[.]com/multi script-path=https://example.com/script.js, requires-body=true, timeout=10, tag=multi, argument={removeA,removeB}',
    'http-response ^https?://example[.]com/single script-path=https://example.com/script.js, requires-body=true, timeout=10, tag=single, argument={removeC}',
    'http-response ^https?://example[.]com/plain script-path=https://example.com/script.js, tag=plain, argument="mode=manual"',
  ].join('\n')

  for (const [label, runtimeParser] of [['Beta', parser], ['stable', stableParser]]) {
    const { body } = await convert(source, 'surge-module', {}, 'loon-plugin', {}, { parser: runtimeParser })
    assert.match(body, /#!arguments=removeA:true,removeB:false,removeC:true/, `${label} keeps declared module defaults`)
    assert.ok(body.includes('argument="removeA={{{removeA}}}&removeB={{{removeB}}}"'), `${label} names every multi-key parameter`)
    assert.ok(body.includes('argument="removeC={{{removeC}}}"'), `${label} names a single parameter`)
    assert.ok(body.includes('argument="mode=manual"'), `${label} preserves ordinary string arguments`)
  }
})

test('Beta does not double-wrap declared Surge template arguments', async () => {
  const source = [
    '#!name=哔哩哔哩增强',
    '#!arguments=空降助手策略:DIRECT',
    '[Rule]',
    'DOMAIN,bsbsb.top,{{{空降助手策略}}}',
    'DOMAIN,undeclared.example,{{{undeclared}}}',
  ].join('\n')

  for (const target of ['surge-module', 'shadowrocket-module']) {
    const { body } = await convert(source, target, {}, 'surge-module')
    assert.match(body, /DOMAIN,bsbsb\.top,\{\{\{空降助手策略\}\}\}/)
    assert.match(body, /DOMAIN,undeclared\.example,\{\{\{undeclared\}\}\}/)
    assert.doesNotMatch(body, /\{\{\{\{\{/)
  }
})

test('Beta template wrapping avoids WebKit-incompatible RegExp lookbehind', async () => {
  assert.doesNotMatch(parser, /\(\?</)

  const source = [
    '#!name=相邻模板参数',
    '[Rule]',
    'DOMAIN,adjacent.example,{{{first}}}{{{second}}}',
  ].join('\n')
  const { body } = await convert(source, 'surge-module', {}, 'surge-module')
  assert.match(body, /DOMAIN,adjacent\.example,\{\{\{first\}\}\}\{\{\{second\}\}\}/)
})

test('Stable template wrapping avoids WebKit-incompatible RegExp lookbehind', async () => {
  assert.doesNotMatch(stableParser, /\(\?</)

  const source = [
    '#!name=稳定版相邻模板参数',
    '[Rule]',
    'DOMAIN,adjacent.example,{{{first}}}{{{second}}}',
  ].join('\n')
  const { body } = await convert(source, 'surge-module', {}, 'surge-module', {}, { parser: stableParser })
  assert.match(body, /DOMAIN,adjacent\.example,\{\{\{first\}\}\}\{\{\{second\}\}\}/)
})

test('Loon v2 network-changed maps to a Surge event script', async () => {
  const { body } = await convert(
    'network-changed then script("https://example.com/network.js") with tag="Network"',
    'surge-module'
  )
  assert.match(body, /type=event/)
  assert.match(body, /event-name=network-changed/)
  assert.match(body, /script-path=https:\/\/example\.com\/network\.js/)
})

test('Stash reports Loon v2 network-changed instead of silently dropping it', async () => {
  const { body, notifications } = await convert(
    'network-changed then script("https://example.com/network.js")',
    'stash-stoverride'
  )
  assert.doesNotMatch(body, /- match:/)
  assert.match(JSON.stringify(notifications), /network-changed.*Stash.*诊断项/)
})

test('Loon keeps native v2 and legacy Script order when mixed', async () => {
  const { body } = await convert(
    [
      'response if ${url} ~= /\\/v2-first/ then script("https://example.com/v2-first.js")',
      'http-response /\\/legacy/ script-path=https://example.com/legacy.js',
      'response if ${url} ~= /\\/v2-last/ then script("https://example.com/v2-last.js")',
    ].join('\n'),
    'loon-plugin'
  )
  const first = body.indexOf('https://example.com/v2-first.js')
  const legacy = body.indexOf('https://example.com/legacy.js')
  const last = body.indexOf('https://example.com/v2-last.js')
  assert.ok(first >= 0 && legacy >= 0 && last >= 0)
  assert.ok(first < legacy && legacy < last)
})

test('legacy binary-body-mode keeps Surge compatibility fallback', async () => {
  const { body } = await convert(
    'http-response /\\/wasm\\/ script-path=https://example.com/wasm.js, binary-body-mode=true',
    'surge-module'
  )
  assert.match(body, /requires-body=true/)
  assert.match(body, /engine=webview/)
})

test('Stash comments an unsupported dynamic disable instead of silently enabling it', async () => {
  const { body } = await convert(
    'response if ${url} ~= /\\/api/ then script("https://example.com/a.js") with enable=${enabled}',
    'stash-stoverride'
  )
  assert.match(body, /#    - match:/)
  assert.doesNotMatch(body, /providers:\n(?:(?!#).)*"a_/s)
})

test('unsupported Loon v2 compound conditions are reported', async () => {
  const { body, notifications } = await convert(
    'response if ${url} ~= /\\/api/ && ${response.status} == 200 then script("https://example.com/a.js")',
    'surge-module'
  )
  assert.doesNotMatch(body, /type=http-response/)
  const notificationText = JSON.stringify(notifications)
  assert.match(notificationText, /Loon v2/)
  assert.match(notificationText, /无法等价转换|只转换单一/)
})

test('Loon v2 native reject and JSON actions map completely to Surge', async () => {
  const jqUrl = 'https://example.com/filter.jq'
  const { body, notifications } = await convert(
    [
      'request if ${url} ~= /^https:\\/\\/example\\.com\\/dict/i then reject_dict(200)',
      'request if ${url} ~= /^https:\\/\\/example\\.com\\/missing/i then reject(404)',
      'response if ${url} ~= /^https:\\/\\/example\\.com\\/update/i then response.json.replace(["data.a", "data.b"], [0, 0])',
      'response if ${url} ~= /^https:\\/\\/example\\.com\\/update/i then response.json.delete(["data.ad", "data.banner"])',
      'response if ${url} ~= /^https:\\/\\/example\\.com\\/update/i then response.json.jq(".data.rows |= map(select(.model_type != \\"ads\\"))")',
      `response if \${url} ~= /^https:\\/\\/example\\.com\\/home/i then response.json.jq_file("${jqUrl}")`,
    ].join('\n'),
    'surge-module',
    { [jqUrl]: '.data.items |= map(select(.ad | not))' }
  )

  assert.match(body, /\[Map Local\]/)
  assert.ok(body.includes('data-type=text data="{}" status-code=200 header="Content-Type:application/json"'))
  assert.ok(body.includes('data-type=text data="" status-code=404'))
  assert.match(body, /\[Body Rewrite\]/)
  assert.ok(body.includes('getpath(["data"]) // {}') && body.includes('has("a")'))
  assert.ok(body.includes('delpaths([["data","ad"]])'))
  assert.ok(body.includes('model_type != "ads"'))
  assert.ok(body.includes('.data.items |= map(select(.ad | not))'))
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容|Loon v2.*失败/)
})

test('Loon v2 native Rewrite is preserved in the Loon target section', async () => {
  const { body } = await convert(
    'response if ${url} ~= /^https:\\/\\/example\\.com\\/data/i then response.json.delete("data.ad")',
    'loon-plugin'
  )
  assert.match(body, /\[Rewrite\]/)
  assert.ok(body.includes('response if ${url} ~=') && body.includes('response.json.delete("data.ad")'))
  assert.doesNotMatch(body, /\[Script\][\s\S]*response if \$\{url\}/)
})

test('Loon v2 capture aliases map to Surge rewrite captures and module arguments', async () => {
  const { body, notifications } = await convert(
    [
      'app=select, "tg", "sg", tag=客户端',
      'request if ${url} ~= /^https:\\/\\/t\\.me\\/([A-Za-z][A-Za-z0-9_]{3,30}[A-Za-z0-9])\\/?$/ as item then redirect(307, "${app}://resolve?domain=${item.1}")',
      'request if ${url} ~= /(^https:\\/\\/c\\.pc\\.qq\\.com\\/middlem\\.html\\?pfurl=)(http.*)(&pfuin=.*)/i as urlMatch then redirect(307, "${urlMatch.2}")',
      'request if ${url} ~= /^https:\\/\\/spclient\\.wg\\.spotify\\.com\\/artistview\\/v1\\/artist\\/(.*)&platform=iphone/i as urlMatch then url.replace("https://spclient.wg.spotify.com/artistview/v1/artist/${urlMatch.1}&platform=ipad")',
    ].join('\n'),
    'surge-module'
  )
  assert.match(body, /\{\{\{app\}\}\}:\/\/resolve\?domain=\$1 307/)
  assert.ok(body.includes('$2 307'))
  assert.ok(body.includes('https://spclient.wg.spotify.com/artistview/v1/artist/$1&platform=ipad header'))
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容|Loon v2.*失败/)
})

test('legacy URL rewrites upgrade to native Loon v2 actions', async () => {
  const { body, notifications } = await convert(
    [
      '^https?:\\/\\/example\\.com\\/blocked url reject',
      '^https?:\\/\\/example\\.com\\/dict url - reject-dict',
      '^https?:\\/\\/example\\.com\\/redirect url 302 https://example.com/new',
      '^https?:\\/\\/example\\.com\\/replace url header https://example.com/rewritten',
    ].join('\n'),
    'loon-plugin',
    {},
    'qx-rewrite'
  )
  const rewrites = sectionLines(body, 'Rewrite')
  assert.ok(rewrites.some(line => line.includes('reject(200)')))
  assert.ok(rewrites.some(line => line.includes('reject_dict(200)')))
  assert.ok(rewrites.some(line => line.includes('redirect(302, "https://example.com/new")')))
  assert.ok(rewrites.some(line => line.includes('url.replace("https://example.com/rewritten")')))
  assert.doesNotMatch(body, /url reject(?:-|$)|url https:\/\/example\.com\/new 302/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法转换|不支持以下内容/)
})

test('legacy Loon body, header, and mock rewrites upgrade to native v2 actions', async () => {
  const { body, notifications } = await convert(
    [
      '^https?:\\/\\/example\\.com\\/body request-body-replace-regex "old" "new"',
      '^https?:\\/\\/example\\.com\\/header response-header-add X-Test yes',
      '^https?:\\/\\/example\\.com\\/mock mock-response-body data-type=json data="{}" status-code=201',
    ].join('\n'),
    'loon-plugin',
    {},
    'loon-plugin',
    { jqEnabled: 'true' }
  )
  const rewrites = sectionLines(body, 'Rewrite')
  assert.ok(rewrites.some(line => line.includes('request.body.replace(/old/, "new")')))
  assert.ok(rewrites.some(line => line.includes('response.header.add("X-Test", "yes")')))
  assert.ok(rewrites.some(line => line.includes('response.body.mock("json", "{}", 201)')))
  assert.doesNotMatch(body, /request-body-replace-regex|response-header-add|mock-response-body/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法转换|不支持以下内容/)
})

test('Loon v2 header.replace and body.replace support regex literals and batches', async () => {
  const { body, notifications } = await convert(
    'response if ${url} ~= /\\/api\\// then response.header.replace(["X-A", "X-B"], [/old/i, /disabled/], ["new", "enabled"]) | response.body.replace([/false/, /disabled/], ["true", "enabled"])',
    'surge-module'
  )
  assert.equal(sectionLines(body, 'Body Rewrite').length, 2)
  assert.equal(sectionLines(body, 'Header Rewrite').length, 2)
  assert.match(body, /"\(\?i\)old" "new"/)
  assert.match(body, /"disabled" "enabled"/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法等价转换|暂不支持 Loon v2 Action/)
})

test('Loon v2 response body mock and mock_file map to Surge Map Local', async () => {
  const { body, notifications } = await convert(
    [
      'response if ${url} ~= /\\/inline\\// then response.body.mock("json", `{"code":0}`, 201)',
      'response if ${url} ~= /\\/asset\\// then response.body.mock_file("png", "https://example.com/a.png", 204)',
      'response if ${url} ~= /\\/base64\\// then response.body.mock("png", "iVBORw0KGgo=", 200, true)',
      'response if ${url} ~= /\\/empty\\// then response.body.mock("text", "", 200)',
    ].join('\n'),
    'surge-module'
  )
  const mapLines = sectionLines(body, 'Map Local')
  assert.equal(mapLines.length, 4)
  assert.ok(mapLines.some(line => line.includes('data-type=text') && line.includes('data="{\\"code\\":0}"') && line.includes('status-code=201')))
  assert.ok(mapLines.some(line => line.includes('data-type=file') && line.includes('data="https://example.com/a.png"') && line.includes('status-code=204')))
  assert.ok(mapLines.some(line => line.includes('data-type=base64') && line.includes('data="iVBORw0KGgo="')))
  assert.ok(mapLines.some(line => line.includes('data-type=text') && line.includes('data=""') && line.includes('status-code=200')))
  assert.match(body, /Content-Type:application\/json/)
  assert.match(body, /Content-Type:image\/png/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法等价转换|暂不支持 Loon v2 Action/)
})

test('Surge Map Local Base64 responses infer a valid Loon body type', async () => {
  const { body, notifications } = await convert(
    [
      '[Map Local]',
      '^https?:\\/\\/api\\.vistopia\\.com\\.cn\\/api\\/v2\\/home\\/advertisement(\\?|$) data-type=base64 data="eyJzdGF0dXMiOiJzdWNjZXNzIiwiZGF0YSI6W119" status-code=200 header="Content-Type: application/json"',
      '^https?:\\/\\/api\\.vistopia\\.com\\.cn\\/api\\/v2\\/other\\/pop-up(\\?|$) data-type=base64 data="eyJzdGF0dXMiOiJlcnJvciIsImRhdGEiOm51bGx9" status-code=404 header="Content-Type: application/json"',
      '^https?:\\/\\/example\\.com\\/image data-type=base64 data="iVBORw0KGgo=" status-code=201 header="Content-Type: image/png"',
    ].join('\n'),
    'loon-plugin',
    {},
    'surge-module'
  )
  const rewrites = sectionLines(body, 'Rewrite')
  assert.ok(rewrites.some(line => line.includes('advertisement') && line.includes('response.body.mock("json"') && line.includes(', 200, true)')))
  assert.ok(rewrites.some(line => line.includes('pop-up') && line.includes('response.body.mock("json"') && line.includes(', 404, true)')))
  assert.ok(rewrites.some(line => line.includes('example\\.com') && line.includes('response.body.mock("png"') && line.includes(', 201, true)')))
  assert.doesNotMatch(body, /response\.body\.mock\("base64"|data-type=base64|mock-response-body/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法等价转换|暂不支持 Loon v2 Action/)
})

test('Loon v2 request body mock converts inline text and diagnoses unsupported resources', async () => {
  const { body, notifications } = await convert(
    [
      'request if ${url} ~= /\\/inline\\// then request.body.mock("json", `{"ok":true}`)',
      'request if ${url} ~= /\\/resource\\// then request.body.mock_file("json", "request.json")',
    ].join('\n'),
    'surge-module'
  )
  assert.match(body, /http-request .*"\(\?s\)\^\.\*\$" "\{\\"ok\\":true\}"/)
  assert.match(JSON.stringify(notifications), /request\.body\.mock_file.*资源文件无法直接转换/)
})

test('QX echo-response upgrades to a native Loon v2 response mock', async () => {
  const { body } = await convert(
    '^https?:\\/\\/example\\.com\\/script url echo-response text/json echo-response https://example.com/mock.js',
    'loon-plugin',
    {},
    'qx-rewrite'
  )
  assert.match(body, /response\.body\.mock_file\("json", "https:\/\/example\.com\/mock\.js", 200\)/)
  assert.doesNotMatch(body, /mock-response-body|data-type=file/)
})

test('Loon mock data and data-path values are always quoted', async () => {
  const { body } = await convert(
    [
      '^https?:\\/\\/example\\.com\\/path mock-response-body data-type=json data-path="https://example.com/data.json"',
      '^https?:\\/\\/example\\.com\\/body mock-response-body data-type=text data="hello"',
      '^https?:\\/\\/example\\.com\\/empty mock-response-body data-type=text data=""',
    ].join('\n'),
    'loon-plugin'
  )
  assert.match(body, /response\.body\.mock_file\("json", "https:\/\/example\.com\/data\.json", 200\)/)
  assert.match(body, /response\.body\.mock\("text", "hello", 200\)/)
  assert.match(body, /response\.body\.mock\("text", "", 200\)/)
  assert.doesNotMatch(body, /mock-response-body|data-path=https:\/\/example\.com\/data\.json/)
})

test('Beta keeps Loon-supported AND rules instead of filtering them as policies', async () => {
  const { body, notifications } = await convert(
    [
      'AND, ((DOMAIN-KEYWORD, chatgpt-async-webps-prod-), (DOMAIN-SUFFIX, webpubsub.azure.com))',
      'AND, ((DOMAIN-KEYWORD, openaicom-api-), (DOMAIN-SUFFIX, azurefd.net))',
    ].join('\n'),
    'loon-plugin',
    {},
    'surge-module'
  )
  assert.match(body, /\[Rule\]/)
  assert.ok(body.includes('AND,((DOMAIN-KEYWORD,chatgpt-async-webps-prod-),(DOMAIN-SUFFIX,webpubsub.azure.com))'))
  assert.ok(body.includes('AND,((DOMAIN-KEYWORD,openaicom-api-),(DOMAIN-SUFFIX,azurefd.net))'))
  assert.doesNotMatch(JSON.stringify(notifications), /不是loon内置策略/)
})

test('Beta does not attach pre-matching flags to AND rules containing PROTOCOL', async () => {
  const source = 'AND, ((PROTOCOL, STUN), (DOMAIN-KEYWORD, smzdm.)), REJECT'
  for (const target of ['surge-module', 'shadowrocket-module']) {
    const { body, logs } = await convert(source, target, {}, 'loon-plugin', { sni: '.', pm: '.' })

    assert.match(body, /AND,\(\(PROTOCOL,STUN\),\(DOMAIN-KEYWORD,smzdm\.(?:,extended-matching)?\)\),REJECT/)
    assert.doesNotMatch(body, /AND,.*pre-matching/)
    assert.doesNotMatch(logs.join('\n'), /标志 .*不支持应用于规则类型/)
    if (target === 'surge-module') {
      assert.match(body, /DOMAIN-KEYWORD,smzdm\.,extended-matching/)
      assert.equal(logs.filter(line => /PROTOCOL/.test(line)).length, 1)
    } else {
      assert.doesNotMatch(body, /DOMAIN-KEYWORD,smzdm\.,extended-matching/)
      assert.equal(logs.filter(line => /PROTOCOL/.test(line)).length, 0)
    }
  }
})

test('Beta validates nested logical children before adding pre-matching', async () => {
  const source = 'OR, ((DOMAIN, allowed.example), (AND, ((PROTOCOL, STUN), (DOMAIN-SUFFIX, inner.example)), REJECT)), REJECT'
  const { body, logs } = await convert(source, 'surge-module', {}, 'loon-plugin', { sni: '.', pm: '.' })

  assert.doesNotMatch(body, /pre-matching/)
  assert.match(body, /DOMAIN,allowed\.example,extended-matching/)
  assert.match(body, /DOMAIN-SUFFIX,inner\.example,extended-matching/)
  assert.doesNotMatch(body, /PROTOCOL,STUN,extended-matching|PROTOCOL,STUN,pre-matching/)
  assert.equal(logs.filter(line => /PROTOCOL/.test(line)).length, 1)
})

test('Beta keeps pre-matching on fully supported logical rules', async () => {
  const source = 'AND, ((DOMAIN, allowed.example), (DOMAIN-SUFFIX, inner.example)), REJECT'
  const { body, logs } = await convert(source, 'surge-module', {}, 'loon-plugin', { pm: '.' })

  assert.match(body, /AND,\(\(DOMAIN,allowed\.example\),\(DOMAIN-SUFFIX,inner\.example\)\),REJECT,pre-matching/)
  assert.doesNotMatch(logs.join('\n'), /标志 .*不支持应用于规则类型/)
})

test('Beta scopes no-resolve to supported child rule types', async () => {
  const source = 'AND, ((IP-CIDR, 10.0.0.0\/8), (DOMAIN, allowed.example)), REJECT'
  const { body, logs } = await convert(source, 'surge-module', {}, 'loon-plugin', { nore: 'true' })

  assert.match(body, /IP-CIDR,10\.0\.0\.0\/8,no-resolve/)
  assert.match(body, /DOMAIN,allowed\.example\)/)
  assert.doesNotMatch(body, /DOMAIN,allowed\.example,no-resolve/)
  assert.doesNotMatch(logs.join('\n'), /标志 .*不支持应用于规则类型/)
})

test('Beta maps Surge local host proxy selection to Loon use-in-proxy', async () => {
  const { body } = await convert(
    [
      '[General]',
      'use-local-host-item-for-proxy = true',
      '[Host]',
      '91.108.56.100 = 91.108.56.147,91.108.56.135,91.108.56.130',
    ].join('\n'),
    'loon-plugin',
    {},
    'surge-module'
  )
  assert.match(body, /\[Host\]/)
  assert.match(
    body,
    /91\.108\.56\.100 = 91\.108\.56\.147,91\.108\.56\.135,91\.108\.56\.130, use-in-proxy=true/
  )
  assert.doesNotMatch(body, /use-local-host-item-for-proxy/)
})

test('Loon v2 keeps jq fallback operators inside quoted actions', async () => {
  const source = 'response if ${url} ~= /^https:\\/\\/acs\\.m\\.goofish\\.com\\/gw\\/adapter\\//i then response.json.jq(".data.items |= map(select((.template.name? // \\"\\") | test(\\"^my_fy[0-9]+_header$\\")))")'
  const { body, notifications } = await convert(source, 'surge-module')
  assert.equal(sectionLines(body, 'Body Rewrite').length, 1)
  assert.ok(body.includes('.template.name? //'))
  assert.doesNotMatch(JSON.stringify(notifications), /不支持以下内容|Action 缺少结束括号/)
})

test('Beta makes query-key URL matching order-insensitive across converted regex targets', async () => {
  const pattern = String.raw`^https:\/\/poi\.map\.xiaojukeji\.com\/mapapi\/startinfo\?api_version`
  const normalized = String.raw`^https:\/\/poi\.map\.xiaojukeji\.com\/mapapi\/startinfo\?(?:[^#?&]+&)*api_version`
  const source = [
    '#!name=query order compatibility',
    '[Rewrite]',
    `response if \${url} ~= /${pattern}/i then response.json.delete("rec_destination")`,
    '[URL Rewrite]',
    `${pattern} url reject`,
    '[Header Rewrite]',
    `${pattern} response-header-del X-Test`,
    '[Body Rewrite]',
    `http-response-jq ${pattern} '.'`,
    '[Script]',
    `http-response ${pattern} requires-body=true, script-path=https://example.com/a.js`,
  ].join('\n')

  const shuffledUrl =
    'https://poi.map.xiaojukeji.com/mapapi/startinfo?acc_key=redacted&access_key_id=1&api_version=1.0.4'
  const matcher = new RegExp(normalized, 'i')
  assert.ok(matcher.test(shuffledUrl))
  assert.ok(!matcher.test('https://poi.map.xiaojukeji.com/mapapi/startinfo?not_api_version=1'))

  for (const target of ['surge-module', 'shadowrocket-module', 'stash-stoverride']) {
    const { body } = await convert(source, target)
    assert.ok(body.includes(normalized), `${target} did not normalize the query matcher`)
  }

  const loon = await convert(source, 'loon-plugin')
  assert.ok(loon.body.includes(pattern))
  assert.ok(!loon.body.includes(normalized))
})

test('real 什么值得买 Loon plugin converts all native actions for Surge', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'fixtures', 'smzdm_remove_ads.lpx'), 'utf8')
  const jqUrl = 'https://kelee.one/Resource/JQLang/smzdm/home_smzdm_remove_ads.jq'
  const jq = fs.readFileSync(path.join(__dirname, 'fixtures', 'smzdm_home_remove_ads.jq'), 'utf8')
  const { body, notifications } = await convert(source, 'surge-module', { [jqUrl]: jq })
  assert.equal(sectionLines(body, 'Rule').length, 1)
  assert.equal(sectionLines(body, 'Body Rewrite').length, 28)
  assert.equal(sectionLines(body, 'Map Local').length, 7)
  assert.equal(sectionLines(body, 'MITM').length, 1)
  assert.match(body, /zz_content/)
  assert.match(body, /Content-Type:application\/json/)
  assert.doesNotMatch(JSON.stringify(notifications), /无法等价转换|不支持以下内容|失败/)
})

test('readable Loon .lpx source is not mistaken for an encrypted plugin', async () => {
  const sourceUrl = 'https://example.com/plain.lpx?token=1'
  const source = ['#!name=Plain Loon plugin', '[Rule]', 'DOMAIN-SUFFIX,example.com,DIRECT'].join('\n')
  const { body, notifications } = await convert(
    '',
    'surge-module',
    { [sourceUrl]: source },
    'loon-plugin',
    {},
    { sourceUrl }
  )

  assert.match(body, /example\.com/)
  assert.doesNotMatch(body, /Script Hub 重写转换: ❌/)
  assert.doesNotMatch(JSON.stringify(notifications), /加密私有插件|插件头内容/)
})

test('Loon .lpx source without a readable header is identified as encrypted', async () => {
  const sourceUrl = 'https://example.com/private.lpx'
  const { body, notifications } = await convert(
    '',
    'surge-module',
    { [sourceUrl]: 'encrypted payload' },
    'loon-plugin',
    {},
    { sourceUrl }
  )

  assert.match(body, /⚠️ 读取不到 Loon 插件头内容，判定为 Loon 加密的私有插件\(.lpx\)/)
  assert.match(JSON.stringify(notifications), /⚠️ 读取不到 Loon 插件头内容|加密的私有插件/)
})

test('Beta host modules route the Shadowrocket target into the converter', () => {
  const moduleFiles = [
    '../modules/script-hub.beta.surge.sgmodule',
    '../modules/script-hub.beta.egern.yaml',
    '../modules/script-hub.beta.loon.plugin',
    '../modules/script-hub.beta.rocket.module',
    '../modules/script-hub.beta.stash.stoverride',
    '../modules/script-hub.beta.qx.conf',
  ]
  for (const relative of moduleFiles) {
    const moduleText = fs.readFileSync(path.join(__dirname, relative), 'utf8')
    assert.match(moduleText, /shadowrocket-module/, relative)
    assert.match(moduleText, /Rewrite-Parser\.beta\.js/, relative)
  }
})

test('Beta Loon module uses native Loon v2 Script syntax', () => {
  const moduleText = fs.readFileSync(path.join(__dirname, '../modules/script-hub.beta.loon.plugin'), 'utf8')
  const scriptLines = moduleText
    .split(/\r?\n/)
    .filter(line => /^request if \$\{url\}/.test(line))
  assert.equal(scriptLines.length, 4)
  assert.ok(scriptLines.every(line => / then script\(".*\.beta\.js"\) with /.test(line)))
  assert.ok(scriptLines.some(line => /shadowrocket-module/.test(line)))
  assert.doesNotMatch(moduleText, /^http-request .*script-path=/m)
  assert.doesNotMatch(moduleText, /force-http-engine-hosts\s*=/)
})
