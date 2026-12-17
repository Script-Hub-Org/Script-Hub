/***************************
支持将 QX重写 Surge模块 Loon插件 解析至Surge Shadowrocket Loon Stash

远程重写支持多链接输入，链接间用😂连接 可以 重写 模块 插件 混合传入

说明
原脚本作者@小白脸 脚本修改@chengkongyiban
感谢@xream 提供的replace-Header.js
               echo-response.js
感谢@mieqq 提供的replace-body.js
插件图标用的 @Keikinn 的 StickerOnScreen项目 以及 @Toperlock 的图标库项目，感谢

项目地址:
https://github.com/Script-Hub-Org/Script-Hub
***************************/

const script_start = Date.now()
const JS_NAME = 'Script Hub: 重写转换'
const ENCRYPTED_LPX_MESSAGE =
  '⚠️ 读取不到 Loon 插件头内容，判定为 Loon 加密的私有插件(.lpx)，Script Hub 无法处理'
const $ = new Env(JS_NAME)

let arg
if (typeof $argument != 'undefined') {
  arg = Object.fromEntries($argument.split('&').map(item => item.split('=')))
} else {
  arg = {}
}
// 超时设置 与 script-converter.js 相同
const HTTP_TIMEOUT = ($.getval('Parser_http_timeout') ?? 20) * 1000

const url = $request.url
const req = url.split(/file\/_start_\//)[1].split(/\/_end_\//)[0]
const reqArr = req.match('%F0%9F%98%82') ? req.split('%F0%9F%98%82') : [req]
//$.log("原始链接：" + req);
const urlArg = url.split(/\/_end_\//)[1]

//获取参数
const queryObject = parseQueryString(urlArg)
//$.log("参数:" + $.toStr(queryObject));

// 来源
const fromType = queryObject.type
//目标app
const targetApp = queryObject.target
const app = targetApp.split('-')[0]
const isSurgeiOS = targetApp == 'surge-module'
const isStashiOS = targetApp == 'stash-stoverride'
const isLooniOS = targetApp == 'loon-plugin'
const isShadowrocket = targetApp == 'shadowrocket-module'

const evJsori = queryObject.evalScriptori
const evJsmodi = queryObject.evalScriptmodi
const evUrlori = queryObject.evalUrlori
const evUrlmodi = queryObject.evalUrlmodi

const prepend = queryObject.prepend
const scEvJsori = queryObject.evJsori
const scEvJsmodi = queryObject.evJsmodi
const scEvUrlori = queryObject.evUrlori
const scEvUrlmodi = queryObject.evUrlmodi

let noNtf = queryObject.noNtf ? istrue(queryObject.noNtf) : false //默认开启通知

const localsetNtf = ($.lodash_get(arg, 'Notify') || $.getval('ScriptHub通知') || '').trim()
if (/^开启(?:通知)?$/.test(localsetNtf)) noNtf = false
else if (/^关闭(?:通知)?$/.test(localsetNtf)) noNtf = true

let jqEnabled = istrue(queryObject.jqEnabled)
let openMsgHtml = istrue(queryObject.openMsgHtml)

noNtf = openMsgHtml ? true : noNtf

let nName = queryObject.n != undefined ? getArgArr(queryObject.n) : null //名字简介
let category = queryObject.category ?? null
let icon = queryObject.icon ?? null
let Pin0 = queryObject.y != undefined ? getArgArr(queryObject.y).filter(item => item.trim()) : null //保留
let Pout0 = queryObject.x != undefined ? getArgArr(queryObject.x).filter(item => item.trim()) : null //排除
let hnAdd = queryObject.hnadd != undefined ? queryObject.hnadd.split(/\s*,\s*/) : null //加
let hnDel = queryObject.hndel != undefined ? queryObject.hndel.split(/\s*,\s*/) : null //减
let hnRegDel = queryObject.hnregdel != undefined ? new RegExp(queryObject.hnregdel) : null //正则删除hostname
let synMitm = istrue(queryObject.synMitm) //将force与mitm同步
let delNoteSc = istrue(queryObject.del)
let nCron = queryObject.cron != undefined ? getArgArr(queryObject.cron) : null //替换cron目标
let ncronexp = queryObject.cronexp != undefined ? queryObject.cronexp.replace(/\./g, ' ').split('+') : null //新cronexp
let nArgTarget = queryObject.arg != undefined ? getArgArr(queryObject.arg) : null //arg目标
let nArg = queryObject.argv != undefined ? getArgArr(queryObject.argv) : null //arg参数
let nTilesTarget = queryObject.tiles != undefined ? getArgArr(queryObject.tiles) : null
let ntilescolor = queryObject.tcolor != undefined ? getArgArr(queryObject.tcolor) : null
let nPolicy = queryObject.policy != undefined ? queryObject.policy : null
let njsnametarget = queryObject.njsnametarget != undefined ? getArgArr(queryObject.njsnametarget) : null //修改脚本名目标
let njsname = queryObject.njsname != undefined ? getArgArr(queryObject.njsname) : null //修改脚本名
let timeoutt = queryObject.timeoutt != undefined ? getArgArr(queryObject.timeoutt) : null //修改超时目标
let timeoutv = queryObject.timeoutv != undefined ? getArgArr(queryObject.timeoutv) : null //修改超时的值
let enginet = queryObject.enginet != undefined ? getArgArr(queryObject.enginet) : null //修改引擎目标
let enginev = queryObject.enginev != undefined ? getArgArr(queryObject.enginev) : null //修改引擎的值
let jsConverter = queryObject.jsc != undefined ? getArgArr(queryObject.jsc) : null //脚本转换1
let jsConverter2 = queryObject.jsc2 != undefined ? getArgArr(queryObject.jsc2) : null //脚本转换2
let compatibilityOnly = istrue(queryObject.compatibilityOnly) //兼容转换
let keepHeader = istrue(queryObject.keepHeader) //保留mock header
let jsDelivr = istrue(queryObject.jsDelivr) //开启jsDelivr
let localText = queryObject.localtext != undefined ? '\n' + queryObject.localtext : '' //纯文本输入
let ipNoResolve = istrue(queryObject.nore) //ip规则不解析域名
let sni = queryObject.sni != undefined ? getArgArr(queryObject.sni) : null //sni嗅探
let pm = queryObject.pm != undefined ? getArgArr(queryObject.pm) : null // pre-matching
let sufkeepHeader = keepHeader == true ? '&keepHeader=true' : '' //用于保留header的后缀
let sufjsDelivr = jsDelivr == true ? '&jsDelivr=true' : '' //用于开启jsDeliver的后缀

//用于自定义发送请求的请求头
const reqHeaders = {
  headers: {
    'User-Agent': 'script-hub/1.0.0',
  },
}

if (queryObject.headers) {
  decodeURIComponent(queryObject.headers)
    .split(/\r?\n/)
    .map(i => {
      if (/.+:.+/.test(i)) {
        const [_, key, value] = i.match(/^(.*?):(.*)$/)
        if (key?.length > 0 && value?.length > 0) {
          reqHeaders.headers[key] = value
        }
      }
    })
}

//插件图标区域
const iconStatus = $.getval('启用插件随机图标') ?? '启用'
const iconReplace = $.getval('替换原始插件图标') ?? '禁用'
const iconLibrary1 = $.getval('插件随机图标合集') ?? 'Doraemon(100P)'
const iconLibrary2 = iconLibrary1.split('(')[0]
const iconFormat = /gif/i.test(iconLibrary2) ? '.gif' : '.png'

//统一前置声明变量
let name,
  desc,
  randomicon,
  body,
  jscStatus,
  jsc2Status,
  jsPre,
  jsSuf,
  mark,
  noteK,
  ruletype,
  rulenore,
  rulesni,
  rulepm,
  rulePandV,
  rulepolicy,
  rulevalue,
  modistatus,
  hostdomain,
  hostvalue,
  panelname,
  title,
  content,
  style,
  scriptname,
  jsurl,
  jsname,
  img,
  jsfrom,
  jstype,
  eventname,
  size,
  proto,
  engine,
  jsenable,
  jsptn,
  jsarg,
  rebody,
  wakesys,
  cronexp,
  ability,
  updatetime,
  timeout,
  tilesicon,
  tilescolor,
  urlInNum,
  noteK2,
  noteK4,
  noteKn4,
  noteKn6,
  noteKn8,
  rwtype,
  rwptn,
  rwvalue,
  ori,
  MITM,
  force,
  result

let Rewrite = isLooniOS ? '[Rewrite]' : '[URL Rewrite]'

//随机插件图标
if ((isStashiOS || isLooniOS) && iconStatus == '启用') {
  const stickerStartNum = 1001
  const stickerSum = iconLibrary1.split('(')[1].split('P')[0]
  let randomStickerNum = parseInt(stickerStartNum + Math.random() * stickerSum).toString()
  randomicon =
    'https://github.com/Toperlock/Quantumult/raw/main/icon/' +
    iconLibrary2 +
    '/' +
    iconLibrary2 +
    '-' +
    randomStickerNum +
    iconFormat
}

//通知名区域
let rewriteName = req.substring(req.lastIndexOf('/') + 1).split('.')[0]
let resFile = urlArg.split('?')[0]
let resFileName = resFile.substring(0, resFile.lastIndexOf('.'))
let notifyName
if (nName != null && nName[0] != '') {
  notifyName = nName[0]
} else {
  notifyName = resFileName
}

//修改名字和简介
if (nName === null) {
  name = rewriteName
  desc = name
} else {
  name = nName[0] != '' ? nName[0] : rewriteName
  desc = nName[1] != undefined ? nName[1] : name
}

let modInfoObj = {
  name: name,
  desc: desc,
  author: '',
  icon: randomicon,
  category: '',
}

//信息中转站
let bodyBox = [] //存储待转换的内容
let unreadableLpxSources = [] //读取不到 Loon 插件头的 .lpx 来源
let otherRule = [] //不支持的规则&脚本
let notBuildInPolicy = [] //不是内置策略的规则
let inBox = [] //被释放的重写或规则
let outBox = [] //被排除的重写或规则
let modInfoBox = [] //模块简介等信息
let modInputBox = [] //loon插件的可交互按钮
let hostBox = [] //host
let ruleBox = [] //规则
let rwBox = [] //重写
let rwhdBox = [] //HeaderRewrite
let rwbodyBox = [] // Body Rewrite
let panelBox = [] //Panel信息
let jsBox = [] //脚本
let mockBox = [] //MapLocal或echo-response
let hnBox = [] //MITM主机名
let fheBox = [] //force-http-engine
let skipBox = [] //skip-ip
let realBox = [] //real-ip
let useLocalHostItemForProxy = null // Surge General: use-local-host-item-for-proxy
let hndelBox = [] //正则剔除的主机名
let sgArg = [] //surge模块参数
let stashArgumentKeys = new Set() //Stash 脚本参数声明
let loonSgArg = [] //转换为 Loon 时实际需要保留的参数
let surgeRuleToggleArgs = new Map() //Surge 用行首 # 注释控制脚本启停的参数
let argumentKeyRenameMap = new Map() //Surge 模板参数名 -> 脚本实际读取的 $argument key
let loonV2Warnings = [] //Loon v2 转换时无法完全表达的能力
let targetCompatibilityWarnings = [] //跨目标转换的语义差异提示
let loonV2NormalizedLines = new Set() //已归一化的 Loon v2 行，用于保留可转换的 Generic Script
let loonV2NativeLines = [] //目标仍为 Loon 时保留原生 v2 语法，避免丢失组合条件

let hnaddMethod = '%APPEND%'
let fheaddMethod = '%APPEND%'
let skipaddMethod = '%APPEND%'
let realaddMethod = '%APPEND%'

let hn2 = false //surge模块中带有禁用MITM参数时无法捕捉hostname，此变量用以判断有无此类参数，以便后续解析
let hn2name = 'hostname'

//待输出
let modInfo = [] //模块简介
let loonArg = [] //[Argument]
let httpFrame = '' //Stash的http:父框架
let tiles = [] //磁贴覆写
let General = []
let Panel = []
let host = []
let rules = []
let URLRewrite = []
let HeaderRewrite = []
let BodyRewrite = []
let MapLocal = []
let script = []
let cron = []
let providers = []

hnBox = hnAdd != null ? hnAdd : []

const jsRegex =
  /\s*[=,]\s*(?:script-path|pattern|timeout|argument|script-update-interval|requires-body|max-size|ability|binary-body-mode|cronexpr?|wake-system|enabled?|engine|tag|type|img-url|icon|debug|event-name|desc)\s*=\s*/

const panelRegex = /\s*[=,]\s*(?:title|content|style|script-name|update-interval)\s*=\s*/

const policyRegex = /^(direct|reject-?(img|video|dict|array|drop|200|tinygif)?(-no-drop)?|\{\{\{[^,]+\}\}\})$/i

const mockRegex = /\s+(?:data-type|status-code|header|data|data-path|mock-data-is-base64)\s*=/

//查询js binarymode相关
let binaryInfo = $.getval('Parser_binary_info')
if (binaryInfo != null && binaryInfo.length > 0) {
  binaryInfo = $.toObj(binaryInfo)
} else {
  binaryInfo = []
}

!(async () => {
  if (!['surge-module', 'shadowrocket-module', 'loon-plugin', 'stash-stoverride'].includes(targetApp)) {
    throw new Error(`当前目标不支持转换：${targetApp || '未知目标'}`)
  }
  if (evUrlori) {
    evUrlori = (await $.http.get(evUrlori)).body
  }
  if (evUrlmodi) {
    evUrlmodi = (await $.http.get(evUrlmodi)).body
  }

  if (req == 'http://local.text') {
    body = localText
  } else {
    for (let i = 0; i < reqArr.length; i++) {
      let res = await http(reqArr[i], reqHeaders)
      let reStatus = res.status
      body = reStatus == 200 ? res.body : reStatus == 404 ? '#!error=404: Not Found' : ''
      reStatus == 404 && noNtf == false && $.msg(JS_NAME, '来源链接已失效', '404: Not Found ---> ' + reqArr[i], '')

      if (reStatus == 200 && isLpxSource(reqArr[i]) && !hasReadableLoonPluginHeader(body)) {
        unreadableLpxSources.push(reqArr[i])
      }

      if (body.match(/^(?:\s)*\/\*[\s\S]*?(?:\r|\n)\s*\*+\//)) {
        body = body.match(/^(?:\n|\r)*\/\*([\s\S]*?)(?:\r|\n)\s*\*+\//)[1]
        bodyBox.push(body)
      } else {
        bodyBox.push(body)
      }
    } //for
    body = bodyBox.join('\n\n') + localText
  }

  if (unreadableLpxSources.length > 0) {
    throw new Error(ENCRYPTED_LPX_MESSAGE)
  }

  eval(evJsori)
  eval(evUrlori)

  // [Body Rewrite] 部分 rwbodyBox
  let bodyRewrite = body.match(/(^|\n)\[Body Rewrite\]\n([\s\S]*?)\s*(\n\[|$)/)?.[2]

  if (bodyRewrite) {
    for await (let [y, x] of bodyRewrite.match(/[^\r\n]+/g).entries()) {
      let line = x
        .trim()
        .replace(/^(#|;|\/\/)\s*/, '#')
      let noteK = /^#/.test(line) && !/^#!/.test(line) ? '#' : ''

      if (noteK && hasKeyword(Pin0, line)) {
        line = line.replace(/^#/, '').trim()
        noteK = ''
      }
      if (!noteK && hasKeyword(Pout0, line)) {
        line = '#' + line
        noteK = '#'
        outBox.push(line)
      }

      if (delNoteSc && noteK) continue

      line = noteK ? line.slice(1).trim() : line
      const match = line.match(/^((?:http-request|http-response)(?:-jq)?)\s+?(.*?)\s+?(.*?)$/)
      if (!match) continue
      const [, type, regex, value] = match
      rwbodyBox.push({ type, regex, value, noteK })
    }
  }

  body = body.match(/[^\r\n]+/g)

  for await (let [y, x] of body.entries()) {
    // 保持原始 x
    const _x = x
    //简单处理方便后续操作
    x = x
      .trim()
      .replace(/^(#|;|\/\/)\s*/, '#')
      .replace(/\s+[^\s]+\s+url-and-header\s+/, ' url ')
      .replace(/^#!PROFILE-VERSION-REQUIRED\s+[0-9]+\s+/i, '')
      .replace(/^(#)?host(-suffix|-keyword|-wildcard)?\s*,\s*/i, '$1DOMAIN$2,')
      .replace(/^(#)?ip6-cidr\s*,\s*/i, '$1IP-CIDR6,')
    if (!/^(#|\/\/|;)/.test(x)) {
      x = stripLoonV2InlineComment(x)
    }
    let isCommented = /^#/.test(x) && !/^#!/.test(x)
    let excludedByKeyword = false
    let loonV2ObjectArgument = false
    //去掉注释
    if (hasKeyword(Pin0, x) && /^#/.test(x) && !/^#!/.test(x)) {
      x = x.replace(/^#/, '')
      isCommented = false
      inBox.push(x)
    }

    //增加注释
    const isArgumentMetadata = /^#!arguments\s*=/.test(x)
    if (
      hasKeyword(Pout0, x) &&
      !/^(hostname|force-http-engine-hosts|skip-proxy|always-real-ip|real-ip)\s*=/.test(x) &&
      (!/^#/.test(x) || isArgumentMetadata)
    ) {
      x = '#' + x
      isCommented = excludedByKeyword = true
      outBox.push(x)
    }

    //剔除被注释的重写
    if (delNoteSc && isCommented) {
      x = ''
    }

    // Loon 3.5.1+ 的 Script v2 在转换到其他应用时归一化为内部旧脚本格式，复用现有跨平台输出器。
    // 目标仍为 Loon 时直接保留原生 v2 行，避免丢失 method/status/header 等 Loon 专属组合条件。
    if (fromType === 'loon-plugin' || fromType === 'all-module') {
      const loonV2Source = isCommented && !delNoteSc ? x.replace(/^#/, '').trim() : x
      const loonV2Candidate = /^(request|response|cron|network-changed|generic)\b[\s\S]*\bthen\s+script\s*\(/i.test(loonV2Source)
      if (loonV2Candidate && isLooniOS) {
        const line = applyLoonV2ScriptEdits(loonV2Source)
        loonV2NativeLines.push({ line: isCommented ? `#${line}` : line, num: y })
        continue
      }
      const loonV2 = normalizeLoonV2ScriptLine(loonV2Source, targetApp)
      if (loonV2Candidate && loonV2?.unsupported) {
        if (!isCommented) otherRule.push(`${_x} [Loon v2: ${loonV2.reason}]`)
        continue
      }
      if (loonV2?.line) {
        loonV2ObjectArgument = loonV2.objectArgument
        x = isCommented ? `#${loonV2.line}` : loonV2.line
        loonV2NormalizedLines.add(x)
        if (loonV2.warnings?.length > 0) {
          loonV2Warnings.push(`${_x} → ${loonV2.warnings.join('；')}`)
        }
      }

      // Loon 3.5.1+ 原生 Rewrite Action。旧解析器只认识 legacy rewrite 行，
      // 如果这里不提前消费，request/response.json.* 会被静默丢弃。
      // A v2 `then script(...)` line is first normalized to legacy script
      // syntax above; only native Rewrite Action lines should reach the
      // Rewrite Action parser in their original form.
      const loonV2RewriteSource = loonV2?.line ? x : loonV2Source
      const loonV2Rewrite = await normalizeLoonV2RewriteLine(
        loonV2RewriteSource,
        targetApp,
        y,
        isCommented ? '#' : undefined
      )
      if (loonV2Rewrite?.native) {
        URLRewrite.push(isCommented ? `#${loonV2Source}` : x)
        continue
      }
      if (loonV2Rewrite?.unsupported) {
        if (!isCommented) otherRule.push(`${_x} [Loon v2: ${loonV2Rewrite.reason}]`)
        continue
      }
      if (loonV2Rewrite?.handled) {
        if (loonV2Rewrite.warnings?.length > 0) {
          loonV2Warnings.push(`${_x} → ${loonV2Rewrite.warnings.join('；')}`)
        }
        continue
      }
    }

    let flags = {}
    //sni嗅探
    if (sni != null) {
      for (let i = 0; i < sni.length; i++) {
        const elem = sni[i].trim()
        // 加入对逻辑规则的判断
        if (isSurgeiOS && x.indexOf(elem) != -1) {
          if (/^(DOMAIN(-\w+)?|RULE-SET|URL-REGEX)/i.test(x) && !/,\s*?extended-matching/i.test(x)) {
            x = x + ',extended-matching'
            break
          } else if (/^(AND|OR|NOT)\s*?,/i.test(x)) {
            // x = x.replace(
            //   /(\(\s*?(?:DOMAIN(?:-\w+)?|RULE-SET|URL-REGEX)\s*?,\s*?(?:(?!,\s*?extended-matching\s*?(?:,|\))).)+?\s*?)((\)\s*?)+?,)/g,
            //   '$1,extended-matching$2'
            // )
            // x = modifyRule(x, 'surge', { extendedMatching: true })
            flags.extendedMatching = true
            break
          }
        }
      } //循环结束
    } //启用sni嗅探结束

    // pre-matching
    if (pm != null) {
      for (let i = 0; i < pm.length; i++) {
        const elem = pm[i].trim()
        // 加入对逻辑规则的判断
        const _rulepolicy = x.match(/,\s*([^,]+?)\s*(\s*,\s*(pre-matching|no-resolve|extended-matching)\s*)*?\s*$/)?.[1]
        if (
          isSurgeiOS &&
          x.indexOf(elem) != -1 &&
          !/,\s*pre-matching/i.test(x) &&
          /^REJECT(-[A-Z]+)*$/i.test(_rulepolicy)
        ) {
          if (
            /^(DOMAIN|DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|DOMAIN-SET|DOMAIN-WILDCARD|IP-CIDR|IP-CIDR6|GEOIP|IP-ASN|SUBNET|DEST-PORT|SRC-PORT|SRC-IP|RULE-SET)\s*?,/i.test(
              x
            )
          ) {
            x = x + ',pre-matching'
            break
          } else if (/^(AND|OR|NOT)\s*?,/i.test(x)) {
            // const pre_matching_regex = /\(\s*?(((?!(AND|NOT|OR))(\w|-))+?)\s*?,\s*?.+?\s*?((\)\s*?)+?,)/g
            // let not_matched = false
            // while ((matched = pre_matching_regex.exec(x))) {
            //   if (
            //     !/^(DOMAIN|DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|DOMAIN-SET|DOMAIN-WILDCARD|IP-CIDR|IP-CIDR6|GEOIP|IP-ASN|SUBNET|DEST-PORT|SRC-PORT|SRC-IP|RULE-SET)$/i.test(
            //       matched?.[1]
            //     )
            //   ) {
            //     not_matched = true
            //     break
            //   }
            // }
            // if (!not_matched) {
            //   x = x + ',pre-matching'
            //   break
            // }
            // x = modifyRule(x, 'surge', { preMatching: true })
            flags.preMatching = true
          }
        }
      } //循环结束
    } //启用 pre-matching 结束
    //ip规则不解析域名
    if (ipNoResolve == true) {
      if (/^(IP(-\w+)?|RULE-SET|GEOIP)/i.test(x) && !/,\s*?no-resolve/i.test(x)) {
        x = x + ',no-resolve'
      } else if (/^(AND|OR|NOT)\s*?,/i.test(x)) {
        // x = x.replace(
        //   /(\(\s*?(?:IP(?:-\w+)?|RULE-SET|GEOIP)\s*?,\s*?(?:(?!,\s*?no-resolve\s*?(?:,|\))).)+?\s*?)((\)\s*?)+?,)/g,
        //   '$1,no-resolve$2'
        // )
        // x = modifyRule(x, 'surge', { noResolve: true })
        flags.noResolve = true
      }
    } //增加ip规则不解析域名结束

    if (/^(AND|OR|NOT)\s*?,/i.test(x)) {
      x = modifyRule(x, 'surge', flags)
    }

    if (jsConverter != null) {
      jscStatus = isJsCon(x, jsConverter)
    }
    if (jsConverter2 != null) {
      jsc2Status = isJsCon(x, jsConverter2)
    }
    if (jsc2Status == true) {
      jscStatus = false
    }

    jsPre = ''
    jsSuf = ''
    if (jscStatus == true || jsc2Status == true) {
      jsPre = 'http://script.hub/convert/_start_/'
    }
    if (jscStatus == true) {
      jsSuf = `/_end_/_yuliu_.js?type=_js_from_-script&target=${app}-script&headers=${encodeURIComponent(
        decodeURIComponent(queryObject.headers || '')
      )}`
    } else if (jsc2Status == true) {
      jsSuf = `/_end_/_yuliu_.js?type=_js_from_-script&target=${app}-script&wrap_response=true&headers=${encodeURIComponent(
        decodeURIComponent(queryObject.headers || '')
      )}`
    }

    if (compatibilityOnly == true && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + '&compatibilityOnly=true'
    }
    if (prepend && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + `&prepend=${encodeURIComponent(prepend)}`
    }
    if (scEvJsori && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + `&evalScriptori=${encodeURIComponent(scEvJsori)}`
    }
    if (scEvJsmodi && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + `&evalScriptmodi=${encodeURIComponent(scEvJsmodi)}`
    }
    if (scEvUrlori && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + `&evalUrlori=${encodeURIComponent(scEvUrlori)}`
    }
    if (scEvUrlmodi && (jscStatus == true || jsc2Status == true)) {
      jsSuf = jsSuf + `&evalUrlmodi=${encodeURIComponent(scEvUrlmodi)}`
    }

    const leadingTemplate = takeLeadingTemplate(x)
    const leadingTemplateIsNameOnly = !!leadingTemplate && /^\s*=/.test(leadingTemplate.rest)
    if (leadingTemplate) {
      x = leadingTemplate.rest
    }

    //模块信息
    if (/^#!.+?=\s*$/.test(x)) {
    } else if (isLooniOS && /^#!(?:select|input)\s*=\s*.+/.test(x)) {
      getInputInfo(x, modInputBox)
    } else if (/^#!.+?=.+/.test(x) && !/^#!(?:select|input|arguments)\s*=\s*.+/.test(x)) {
      getModInfo(x)
    }

    //#!arguments参数
    // x-filtered Argument declarations are still metadata for a preserved
    // commented Script. Parse the original declaration while del=false;
    // del=true has already blanked x and therefore removes it from sgArg.
    const preserveArgumentComment = !delNoteSc && (excludedByKeyword || isCommented)
    const argumentSource = preserveArgumentComment ? x.replace(/^#/, '').trim() : x
    const argumentNote = preserveArgumentComment ? '#' : ''
    if (
      /^#!arguments\s*=\s*.+/.test(argumentSource) ||
      /^[^#].+?=\s*(input|select|switch)\s*,/.test(argumentSource)
    ) {
      parseArguments(argumentSource, argumentNote)
    }

    //hostname
    if (/^hostname\s*=.+/.test(x)) hnaddMethod = getHn(x, hnBox, hnaddMethod, leadingTemplate?.key)

    if (hn2 == true && x.match(hn2name)) hnaddMethod = getHn(x, hnBox, hnaddMethod)

    if (/^force-http-engine-hosts\s*=.+/.test(x)) fheaddMethod = getHn(x, fheBox, fheaddMethod)

    if (/^skip-proxy\s*=.+/.test(x)) skipaddMethod = getHn(x, skipBox, skipaddMethod)

    if (/^(?:always-)?real-ip\s*=.+/.test(x)) realaddMethod = getHn(x, realBox, realaddMethod)

    if (/^use-local-host-item-for-proxy\s*=\s*(true|false)\s*$/i.test(x)) {
      useLocalHostItemForProxy = x.match(/^use-local-host-item-for-proxy\s*=\s*(true|false)\s*$/i)[1].toLowerCase()
    }

    //reject 解析
    if (
      /.+reject(?:-\w+)?$/i.test(x) &&
      !/^#?(DOMAIN.*?\s*,|IP-CIDR6?\s*,|IP-ASN\s*,|OR\s*,|AND\s*,|NOT\s*,|USER-AGENT\s*,|URL-REGEX\s*,|RULE-SET\s*,|DE?ST-PORT\s*,|PROTOCOL\s*,)/i.test(
        x
      ) &&
      !/^#!/.test(x)
    ) {
      mark = getMark(y, body)
      rw_reject(x, mark)
    }

    //重定向 解析
    if (/(?:\s(?:302|307|header)(?:$|\s)|url\s+30(?:2|7)\s)/.test(x)) {
      mark = getMark(y, body)
      rw_redirect(x, mark)
    }

    if (/\s((request|response)-body-json-jq)\s|\surl\sjsonjq-(response|request)-body/.test(_x)) {
      // QX allows a rewrite rule to be disabled by prefixing the whole line
      // with '#'. Parse the uncommented rule only when it is retained. The
      // previous code parsed `_x` directly after `del=true` had blanked `x`,
      // which could leave a disabled JSON-JQ rule in `rwbodyBox` and emit an
      // invalid bare `http-response-jq` line in Surge output.
      if (delNoteSc && isCommented) continue
      const jsonJqSource = _x.trim().replace(/^(#|;|\/\/)[ \t]*/, '')
      const jsonJqMatch = jsonJqSource.match(
        /^(.*?)\s+?(?:url\s+?jsonjq-)?(request|response)-body(?:-json-jq)?\s+?(.*?)\s*$/
      )
      if (!jsonJqMatch) continue
      let [_, regex, type, value] = jsonJqMatch
      const noteK = isCommented ? '#' : ''
      if (jqEnabled && (isSurgeiOS || isStashiOS || isShadowrocket)) {
        const jqPath = value.match(/jq-path="(.+?)"/)?.[1]
        if (jqPath) {
          if (/^https?:\/\//.test(jqPath)) {
            value = `'${(await http(jqPath, reqHeaders)).body.replace(/^\s*#.*$/gm, '').replace(/$\r?\n/gm, ' ')}'`
          } else {
            value = undefined
            const e = `暂不支持本地 JQ 文件:\n${x}`
            console.log(e)
            shNotify(e)
          }
        }
        if (value) {
          value = value.replace(/\s+\/\//g, '//')
          rwbodyBox.push({
            type: `http-${type}-jq`,
            regex,
            value: value.startsWith("'") && value.endsWith("'") ? value : `'${value}'`,
            noteK,
          })
        }
      } else if (isLooniOS) {
        if (/body-json-jq/.test(_x)) {
          URLRewrite.push(_x)
        } else {
          URLRewrite.push(
            `${noteK}${regex} ${type}-body-json-jq ${value.startsWith("'") && value.endsWith("'") ? value : `'${value}'`}`
          )
        }
      }
    }

    if (/\s((request|response)-body-(json-(add|del|replace)|replace-regex))\s/.test(x)) {
      let [_, regex, __, httpType, action, ___, suffix] = x.match(
        /^(.*?)\s+?((request|response)-body-(json-(add|del|replace)|replace-regex))\s+?(.*?)\s*$/
      )
      const suffixArray = suffix.split(/\s+/)
      let newSuffixArray = []
      if (action === 'json-del') {
        if (suffix) {
          newSuffixArray = suffixArray.map(item => {
            return parseLoonKey(item)
          })
        }
      } else {
        for (let index = 0; index < suffixArray.length; index += 2) {
          const key = suffixArray[index]
          let value = suffixArray[index + 1]

          if (value != null) {
            newSuffixArray.push([
              parseLoonKey(key),
              ['json-add', 'json-replace'].includes(action) ? parseLoonValue(value) : parseLoonKey(value),
            ])
          }
        }
      }
      const jsurl = 'https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/scripts/body-rewrite.js'
      let jstype = `http-${httpType}`
      const jsptn = regex
      let args = [[action, newSuffixArray]]

      if (jqEnabled && (isSurgeiOS || isStashiOS || isShadowrocket)) {
        if (action === 'json-add') {
          newSuffixArray.forEach(item => {
            const paths = parseJsonPath(item[0])
            rwbodyBox.push({
              type: `${jstype}-jq`,
              regex: jsptn,
              value: `'setpath(${JSON.stringify(paths)}; ${JSON.stringify(item[1])})'`,
            })
          })
        } else if (action === 'json-del') {
          newSuffixArray.forEach(item => {
            const paths = parseJsonPath(item)
            rwbodyBox.push({ type: `${jstype}-jq`, regex: jsptn, value: `'delpaths([${JSON.stringify(paths)}])'` })
          })
        } else if (action === 'json-replace') {
          newSuffixArray.forEach(item => {
            const paths = parseJsonPath(item[0])
            const parant = [...paths]
            const last = parant.pop()
            rwbodyBox.push({
              type: `${jstype}-jq`,
              regex: jsptn,
              value: `'if (getpath(${JSON.stringify(parant)}) | has(${
                /^\d+$/.test(last) ? last : `"${last}"`
              })) then (setpath(${JSON.stringify(paths)}; ${JSON.stringify(item[1])})) else . end'`,
            })
          })
        } else {
          newSuffixArray = newSuffixArray.map(item => item.join(' '))
          rwbodyBox.push({ type: jstype, regex: jsptn, value: newSuffixArray.join(' ') })
        }
      } else if (jqEnabled && isLooniOS) {
        URLRewrite.push(x)
      } else {
        // console.log(JSON.stringify(args, null, 2))
        const index = jsBox.findIndex(i => i.jsurl === jsurl && i.jstype === jstype && i.jsptn === jsptn)
        if (index === -1) {
          jsBox.push({
            jsname: `body_rewrite_${y}`,
            jstype,
            jsptn,
            jsurl,
            rebody: true,
            size: -1,
            timeout: '30',
            jsarg: encodeURIComponent(JSON.stringify(args)),
            ori: x,
            num: y,
          })
        } else {
          let jsargs = JSON.parse(decodeURIComponent(jsBox[index].jsarg))
          jsBox[index].jsarg = encodeURIComponent(JSON.stringify([...jsargs, args[0]]))
        }
      }
    }

    //header rewrite 解析
    if (/\s(response-)?header-(?:del|add|replace|replace-regex)\s/.test(x)) {
      mark = getMark(y, body)
      noteK = isNoteK(x)
      x = x.replace(/^#/, '')
      if (fromType === 'loon-plugin') {
        let [_, __, prefix, isResponseHeaderRewrite, action, suffix] = x.match(
          /^((.*?\s)(response-)?(header-(?:del|add|replace|replace-regex)\s))\s*(.*?)\s*$/
        )
        prefix = `${isResponseHeaderRewrite ? 'http-response' : 'http-request'} ${prefix}${action}`
        const suffixArray = suffix.split(/\s+/)
        const newSuffixArray = []
        if (/\s(response-)?header-del\s/.test(prefix)) {
          for (let index = 0; index < suffixArray.length; index++) {
            const key = suffixArray[index]
            newSuffixArray.push(`'${parseLoonKey(key)}'`)
          }
        } else if (/\s(response-)?header-replace-regex\s/.test(prefix)) {
          for (let index = 0; index < suffixArray.length; index += 3) {
            const key = suffixArray[index]
            const value = `${`'${parseLoonKey(suffixArray[index + 1])}'`} ${`'${parseLoonKey(
              suffixArray[index + 2]
            )}'`}`
            if (value != null) {
              newSuffixArray.push(`'${parseLoonKey(key)}' ${value}`)
            }
          }
        } else {
          for (let index = 0; index < suffixArray.length; index += 2) {
            const key = suffixArray[index]
            const value = suffixArray[index + 1]
            if (value != null) {
              newSuffixArray.push(`'${parseLoonKey(key)}' '${parseLoonKey(value)}'`)
            }
          }
        }
        // console.log({ mark, noteK, x })
        for (let index = 0; index < newSuffixArray.length; index++) {
          let i = newSuffixArray[index]
          rwhdBox.push({ mark, noteK, x: `${prefix}${i}` })
        }
      } else {
        rwhdBox.push({ mark, noteK, x })
      }
    }

    //(request|response)-(header|body) 解析
    if (/\surl\s+(?:request|response)-(?:header|body)\s/i.test(x)) {
      mark = getMark(y, body)
      getQxReInfo(x, y, mark)
    }

    //rule解析
    if (
      /^(#|\/\/|;)?\s*?(domain|domain-suffix|domain-keyword|domain-set|domain-wildcard|ip-cidr|ip-cidr6|geoip|ip-asn|rule-set|url-regex|user-agent|process-name|subnet|dest-port|dst-port|in-port|src-port|src-ip|protocol|network|script|hostname-type|cellular-radio|device-name|domain-regex|geosite|ip-suffix|src-geoip|src-ip-asn|src-ip-cidr|src-ip-suffix|in-type|in-user|in-name|process-path|process-path-regex|process-name-regex|uid|dscp|sub-rule|match|and|or|not)\s*?,.+/i.test(
        x
      )
    ) {
      mark = getMark(y, body)
      noteK = isNoteK(x)
      ruletype = x.split(/\s*,\s*/)[0].replace(/^#/, '')
      rulenore = /,\s*no-resolve/.test(x) ? ',no-resolve' : ''
      rulesni = /,\s*extended-matching/.test(x) ? ',extended-matching' : ''
      rulepm = /,\s*pre-matching/.test(x) ? ',pre-matching' : ''
      rulePandV = x
        .replace(/^#/, '')
        .replace(ruletype, '')
        .replace(/\s*,\s*no-resolve/, '')
        .replace(/\s*,\s*extended-matching/, '')
        .replace(/\s*,\s*pre-matching/, '')
        .replace(/^\s*,\s*/, '')
      rulepolicy = getPolicy(rulePandV)
      rulevalue = rulePandV
        .replace(rulepolicy, '')
        .replace(/\s*,\s*$/, '')
        .replace(/"/g, '')

      if (nPolicy != null && !policyRegex.test(rulepolicy)) {
        rulepolicy = nPolicy
        modistatus = 'yes'
      } else {
        modistatus = 'no'
      }
      ruleBox.push({ mark, noteK, ruletype, rulevalue, rulepolicy, rulenore, rulesni, rulepm, ori: x, modistatus })
    } //rule解析结束

    //host解析
    const hostProxyMatch = x.match(/,\s*use-in-proxy\s*=\s*(true|false)\s*$/i)
    const hostLine = hostProxyMatch ? x.slice(0, hostProxyMatch.index).trim() : x
    if (
      /^#?(?:\*|localhost|[-*?0-9a-z]+\.[-*.?0-9a-z]+)\s*=\s*(?:sever\s*:\s*|script\s*:\s*)?[\s0-9a-z:/,.]+$/i.test(
        hostLine
      )
    ) {
      noteK = isNoteK(x)
      mark = getMark(y, body)
      hostdomain = hostLine.split(/\s*=\s*/)[0]
      hostvalue = hostLine.split(/\s*=\s*/)[1]
      hostBox.push({
        mark,
        noteK,
        hostdomain,
        hostvalue,
        useInProxy: hostProxyMatch?.[1]?.toLowerCase() || null,
        ori: x,
      })
    }

    //Panel信息
    if (/[=,]\s*script-name\s*=.+/.test(x)) {
      mark = getMark(y, body)
      noteK = isNoteK(x)
      panelname = x.split(/\s*=/)[0].replace(/^#/, '')
      title = getJsInfo(x, /[=,\s]\s*title\s*=\s*/)
      content = getJsInfo(x, /[=,\s]\s*content\s*=\s*/)
      style = getJsInfo(x, /[=,\s]\s*style\s*=\s*/)
      scriptname = getJsInfo(x, /[=,\s]\s*script-name\s*=\s*/)
      updatetime = getJsInfo(x, /[=,\s]\s*update-interval\s*=\s*/)
      panelBox.push({
        mark,
        noteK,
        panelname,
        title,
        content,
        style,
        scriptname,
        updatetime,
        toggleKey: !leadingTemplateIsNameOnly ? leadingTemplate?.key || '' : '',
        ori: x,
        num: y,
      })
    } //Panel信息解析结束

    //脚本解析。x 过滤生成的注释在 del=false 时仍要出现在预览结果中。
    const scriptSource = excludedByKeyword && !delNoteSc ? x.replace(/^#/, '').trim() : x
    if (/script-path\s*=.+/.test(scriptSource)) {
      x = scriptSource
      mark = getMark(y, body)
      noteK = excludedByKeyword ? '#' : isNoteK(x)
      jsurl = getJsInfo(x, /script-path\s*=\s*/)
      jsname = leadingTemplateIsNameOnly
        ? leadingTemplate.key
        : /[=,]\s*type\s*=\s*/.test(x)
        ? x.split(/\s*=/)[0].replace(/^#/, '')
        : /,\s*tag\s*=\s*/.test(x)
          ? getJsInfo(x, /,\s*tag\s*=\s*/)
          : jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.'))
      img = getJsInfo(x, /[,\s]\s*img-url\s*=\s*/)
      jsfrom = 'surge'
      jsurl = toJsc(jsurl, jscStatus, jsc2Status, jsfrom)
      jstype = /[=,]\s*type\s*=\s*/.test(x) ? getJsInfo(x, /[=,]\s*type\s*=\s*/) : x.split(/\s+/)[0].replace(/^#/, '')
      eventname = getJsInfo(x, /[=,\s]\s*event-name\s*=\s*/)
      size = getJsInfo(x, /[=,\s]\s*max-size\s*=\s*/)
      proto = getJsInfo(x, /[=,\s]\s*binary-body-mode\s*=\s*/)
      jsptn = /[=,]\s*pattern\s*=\s*/.test(x)
        ? getJsInfo(x, /[=,]\s*pattern\s*=\s*/).replace(/"/g, '')
        : x.split(/\s+/)[1]
      jsptn = /cron|event|network-changed|generic|dns|rule/i.test(jstype) ? '' : jsptn
      jsarg = getJsInfo(x, /[=,\s]\s*argument\s*=\s*/)
      rebody = getJsInfo(x, /[=,\s]\s*requires-body\s*=\s*/)
      wakesys = getJsInfo(x, /[=,\s]\s*wake-system\s*=\s*/)
      cronexp = /cronexpr?\s*=\s*/.test(x)
        ? getJsInfo(x, /[=,\s]\s*cronexpr?\s*=\s*/)
        : /cron\s+"/.test(x)
          ? x.split('"')[1]
          : /cron\s+[^\s]+?\s+/
            ? x.split(/\s/)[1]
            : ''
      ability = getJsInfo(x, /[=,\s]\s*ability\s*=\s*/)
      engine = getJsInfo(x, /[=,\s]\s*engine\s*=\s*/)
      jsenable = getJsInfo(x, /[=,\s]\s*enabled?\s*=\s*/)
      jsenable = jsenable || (!leadingTemplateIsNameOnly && leadingTemplate?.key ? `{${leadingTemplate.key}}` : '')
      getTemplateKeys(jsenable).forEach(key => surgeRuleToggleArgs.set(key, true))
      updatetime = getJsInfo(x, /[=,\s]\s*script-update-interval\s*=\s*/)
      timeout = getJsInfo(x, /[=,\s]\s*timeout\s*=\s*/)
      tilesicon = jstype == 'generic' ? getJsInfo(x, /[=,\s]\s*icon\s*=\s*/, jsRegex) : ''
      tilescolor = jstype == 'generic' && /icon-color=/.test(x) ? x.split('icon-color=')[1].split('&')[0] : '#5d84f8'
      if (nCron != null && jstype != 'cron') {
        for (let i = 0; i < nCron.length; i++) {
          let elem = nCron[i].trim()
          if (x.indexOf(elem) != -1) {
            let jsname = jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.')) + '-cron'
            jsBox.push({
              mark,
              noteK,
              loonV2: loonV2NormalizedLines.has(x),
              jsname,
              img,
              jstype: 'cron',
              jsptn: '',
              jsurl,
              updatetime,
              wakesys: '1',
              timeout: '120',
              jsarg: '',
              rebody: '',
              jsenable,
              ori: x,
              num: y,
            })
          }
        } //for
      }
      // 注释不加
      if (excludedByKeyword || !/^(#|;|\/\/)\s*/.test(x)) {
        jsBox.push({
          mark,
          noteK,
          loonV2: loonV2NormalizedLines.has(x),
          loonV2ObjectArgument,
          jsname,
          img,
          jstype,
          jsptn,
          jsurl,
          rebody,
          proto,
          size,
          ability,
          updatetime,
          timeout,
          jsarg,
          cronexp,
          wakesys,
          tilesicon,
          tilescolor,
          eventname,
          engine,
          jsenable,
          namePrefix: !leadingTemplateIsNameOnly ? leadingTemplate?.key || '' : '',
          ori: x,
          num: y,
        })
      }
      excludedByKeyword && (x = '#' + x)
    } //脚本解析结束

    //qx脚本解析
    if (/\surl\s+script-/.test(x)) {
      x = x.replace(/\s{2,}/g, ' ')
      mark = getMark(y, body)
      noteK = isNoteK(x)
      jstype = x.match(' url script-response') ? 'http-response' : 'http-request'
      urlInNum = x.split(/\s/).indexOf('url')
      jsptn = x.split(/\s/)[urlInNum - 1].replace(/^#/, '')
      jsurl = x.split(/\s/)[urlInNum + 2]
      jsfrom = 'qx'
      jsname = jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.'))
      jsarg = ''
      proto = await isBinaryMode(jsurl, jsname)
      jsurl = toJsc(jsurl, jscStatus, jsc2Status, jsfrom)
      rebody = /\sscript[^\s]*(-body|-analyze)/.test(x) ? 'true' : ''
      size = rebody == 'true' ? '-1' : ''

      if (nCron != null) {
        for (let i = 0; i < nCron.length; i++) {
          let elem = nCron[i].trim()
          if (x.indexOf(elem) != -1) {
            let jsname = jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.')) + '-cron'
            jsBox.push({
              mark,
              noteK,
              jsname,
              jstype: 'cron',
              jsptn: '',
              jsurl,
              wakesys: '1',
              timeout: '120',
              jsarg: '',
              rebody: '',
              ori: x,
              num: y,
            })
          }
        } //for
      }

      jsBox.push({
        mark,
        noteK,
        jsname,
        jstype,
        jsptn,
        jsurl,
        rebody,
        proto,
        size,
        timeout: '60',
        jsarg,
        ori: x,
        num: y,
      })
    } //qx脚本解析结束

    //qx cron脚本解析
    if (
      /^(?!^(?:#!arguments-desc\s*=|#!desc\s*=))[^\s]+\s+[^u\s]+\s+[^\s]+\s+[^\s]+\s+[^\s]+\s+([^\s]+\s+)?(https?|ftp|file):\/\//.test(
        x
      )
    ) {
      mark = getMark(y, body)
      noteK = isNoteK(x)
      cronexp = x
        .replace(/\s{2,}/g, ' ')
        .split(/\s(https?|ftp|file)/)[0]
        .replace(/^#/, '')
      jsurl = x
        .replace(/^#/, '')
        .replace(/\x20{2,}/g, ' ')
        .replace(cronexp, '')
        .split(/\s*,\s*/)[0]
        .trim()
      jsname = /,\s*tag\s*=/.test(x)
        ? getJsInfo(x, /[,\s]\s*tag\s*=\s*/, jsRegex)
        : jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.'))
      img = getJsInfo(x, /[,\s]\s*img-url\s*=\s*/, jsRegex)
      jsfrom = 'qx'
      jsurl = toJsc(jsurl, jscStatus, jsc2Status, jsfrom)
      jsBox.push({
        mark,
        noteK,
        jsname,
        img,
        jstype: 'cron',
        jsptn: '',
        cronexp,
        jsurl,
        jsarg: '',
        wakesys: '1',
        timeout: '120',
        rebody: '',
        ori: x,
        num: y,
      })
    } //qx cron 脚本解析结束

    //mock 解析
    if (/url\s+echo-response\s|\sdata\s*=\s*"|\sdata-type\s*=/.test(x)) {
      mark = getMark(y, body)
      getMockInfo(x, mark, y)
    }
  } //for await循环结束
  //console.log($.toStr(jsBox))
  //去重
  let obj = {}

  inBox = [...new Set(inBox)]

  outBox = [...new Set(outBox)]

  hnBox = [...new Set(hnBox)]

  fheBox = [...new Set(fheBox)]

  skipBox = [...new Set(skipBox)]

  realBox = [...new Set(realBox)]

  ruleBox = [...new Set(ruleBox)]

  modInputBox = modInputBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.a + next.b] ? '' : (obj[next.a + next.b] = curr.push(next))
    return curr
  }, [])

  hostBox = hostBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.hostdomain] ? '' : (obj[next.hostdomain] = curr.push(next))
    return curr
  }, [])

  rwBox = rwBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.rwptn] ? '' : (obj[next.rwptn] = curr.push(next))
    return curr
  }, [])

  // BodyRewrite 需不要去重 会顺序执行
  rwbodyBox = [...new Set(rwbodyBox)]

  panelBox = panelBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.scriptname] ? '' : (obj[next.scriptname] = curr.push(next))
    return curr
  }, [])

  jsBox = jsBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.jstype + next.jsptn + next.jsurl + next.jsarg + next.rebody]
      ? ''
      : (obj[next.jstype + next.jsptn + next.jsurl + next.jsarg + next.rebody] = curr.push(next))
    return curr
  }, [])

  mockBox = mockBox.reduce((curr, next) => {
    /*判断对象中是否已经有该属性  没有的话 push 到 curr数组*/
    obj[next.mockptn] ? '' : (obj[next.mockptn] = curr.push(next))
    return curr
  }, []) //去重结束

  //$.log($.toStr(hnBox))

  inBox = (inBox[0] || '') && `已根据关键词保留以下内容:\n${inBox.join('\n\n')}`
  outBox = (outBox[0] || '') && `已根据关键词排除以下内容:\n${outBox.join('\n')}`

  shNotify(inBox)
  shNotify(outBox)

  //mitm删除主机名
  if (hnDel != null && hnBox.length > 0) hnBox = hnBox.filter(item => hnDel.indexOf(getHnValue(item)) == -1)

  //mitm正则删除主机名
  if (hnRegDel != null) {
    hndelBox = hnBox.filter(item => hnRegDel.test(getHnValue(item)))
    hnBox = hnBox.filter(item => !hnRegDel.test(getHnValue(item)))
  }
  hndelBox.length > 0 && noNtf == false && $.msg(JS_NAME, notifyName + ' 已根据正则剔除主机名', `${hndelBox}`)

  hnBox = pieceHn(hnBox)
  fheBox = pieceHn(fheBox)
  skipBox = pieceHn(skipBox)
  realBox = pieceHn(realBox)
  if (synMitm) fheBox = hnBox

  if ((isSurgeiOS || isShadowrocket) && sgArg.length > 0) {
    let sgargArr = []
    for (let i = 0; i < sgArg.length; i++) {
      let key = sgArg[i].key
      let value = getSurgeArgumentDefault(sgArg[i], surgeRuleToggleArgs.has(key))
      let a = key + ':' + (value === '' ? '""' : value)
      sgargArr.push(a)
    }
    modInfoObj['arguments'] = (sgargArr[0] || '') && `${sgargArr.join(',')}`
    modInfoObj['arguments-desc'] =
      modInfoObj['arguments-desc'] || buildSurgeArgumentsDesc(sgArg, surgeRuleToggleArgs)
  }

  if ((isSurgeiOS || isShadowrocket) && surgeRuleToggleArgs.size > 0) {
    const keys = [...surgeRuleToggleArgs.keys()].join(', ')
    targetCompatibilityWarnings.push(
      `Loon enable 动态布尔值无法由 ${app} 原生表达；已映射为模块行首占位符。相关参数：${keys}；留空启用，填 # 禁用。`
    )
  }

  if (isLooniOS) {
    collectArgumentKeyRenameMap(jsBox)
    loonSgArg = filterLoonArguments(sgArg, jsBox, hnBox, loonV2NativeLines)
  }

  //模块信息输出
  switch (targetApp) {
    case 'surge-module':
    case 'shadowrocket-module':
    case 'loon-plugin':
    case 'stash-stoverride':
      modInfoObj['name'] = nName == null ? modInfoObj['name'] : name
      modInfoObj['desc'] = nName == null ? modInfoObj['desc'] : desc
      modInfoObj['category'] = category == null ? modInfoObj['category'] : category
      // Stash uses `category` for the display category. Surge modules may
      // declare both `#!category` and `#!tag`, but `tag` is mapped to the
      // same Stash key below. Prefer the explicit category and use tag or
      // keyword only as a fallback so the generated YAML has one key.
      if (isStashiOS) {
        modInfoObj['category'] = modInfoObj['category'] || modInfoObj['tag'] || modInfoObj['keyword']
        delete modInfoObj['tag']
        delete modInfoObj['keyword']
      }
      if (icon == null) {
        modInfoObj['icon'] = iconReplace == '禁用' ? modInfoObj['icon'] : randomicon
      } else {
        modInfoObj['icon'] = /\//.test(icon) ? icon : await getIcon(icon)
      }

      for (let key in modInfoObj) {
        if (modInfoObj[key]) {
          let value = modInfoObj[key],
            delsystem = false
          if (key == 'system' && isSurgeiOS) {
            value = value.toLowerCase()
            value = value.includes('mac') ? (value.includes('ios') ? ((delsystem = true), 'mac') : 'mac') : 'ios'
          } else if (isLooniOS && key == 'category') {
            key = 'tag'
          } else if (!isLooniOS && key == 'tag') {
            key = 'category'
          } else if (!isLooniOS && key == 'keyword') {
            key = 'category'
          } else if (isLooniOS && key == 'arguments-desc') {
            continue
          }
          let info = !isStashiOS ? '#!' + key + '=' + value : key + ': |-\n  ' + value
          !delsystem && modInfo.push(info)
        }
      }

      for (let i = 0; i < modInputBox.length; i++) {
        let info = '#!' + modInputBox[i].a + modInputBox[i].b
        modInfo.push(info)
      } //for
      break
  } //模块信息输出结束

  //surge模块参数转[Argument]输出
  if (isLooniOS && loonSgArg.length > 0) {
    applySurgeArgumentsDesc(loonSgArg, modInfoObj['arguments-desc'])
    for (let i = 0; i < loonSgArg.length; i++) {
      let key = argumentKeyRenameMap.get(loonSgArg[i].key) || loonSgArg[i].key
      let isRuleToggle = surgeRuleToggleArgs.has(loonSgArg[i].key) || surgeRuleToggleArgs.has(key)
      let type = isRuleToggle ? 'switch' : loonSgArg[i].type
      let value = formatLoonArgumentValue(loonSgArg[i], type, isRuleToggle)
      let tag = loonSgArg[i].tag
      loonArg.push((loonSgArg[i].noteK ? '#' : '') + key + '=' + type + ',' + value + ',' + tag)
    }
  }

  //rule输出 switch不适合
  for (let i = 0; i < ruleBox.length; i++) {
    noteK = ruleBox[i].noteK ? '#' : ''
    mark = ruleBox[i].mark ? ruleBox[i].mark : ''
    if (noteK != '#' && isStashiOS) {
      noteKn8 = '\n        '
      noteKn6 = '\n      '
      noteKn4 = '\n    '
      noteK4 = '    '
      noteK2 = '  '
    } else {
      noteKn8 = '\n#        '
      noteKn6 = '\n#      '
      noteKn4 = '\n#    '
      noteK4 = '#    '
      noteK2 = '#  '
    }
    ruletype = ruleBox[i].ruletype.toUpperCase()
    rulevalue = ruleBox[i].rulevalue ? ruleBox[i].rulevalue : ''
    rulepolicy = ruleBox[i].rulepolicy ? ruleBox[i].rulepolicy : ''
    rulepolicy =
      policyRegex.test(rulepolicy) && !/\{\{\{[^,]+\}\}\}/.test(rulepolicy) ? rulepolicy.toUpperCase() : rulepolicy
    rulenore = ruleBox[i].rulenore ? ruleBox[i].rulenore : ''
    rulesni = ruleBox[i].rulesni ? ruleBox[i].rulesni : ''
    rulesni = isLooniOS || isStashiOS ? '' : rulesni

    modistatus = ruleBox[i].modistatus
    ori = ruleBox[i].ori
    if (isLooniOS && /^(?:and|or|not)$/i.test(ruletype)) {
      rules.push(mark + noteK + ori)
      continue
    }
    if (/de?st-port/i.test(ruletype)) {
      ruletype = isSurgeiOS || isLooniOS ? 'DEST-PORT' : 'DST-PORT'
    }
    if (/reject-video/i.test(rulepolicy) && !isLooniOS) {
      rulepolicy = 'REJECT-TINYGIF'
    }
    if (/reject-tinygif/i.test(rulepolicy) && isLooniOS) {
      rulepolicy = 'REJECT-IMG'
    }
    if (/reject-(?:dict|array|img)/i.test(rulepolicy) && isSurgeiOS) {
      rulepolicy = 'REJECT-TINYGIF'
    }
    if (/reject-/i.test(rulepolicy) && !/url-regex/i.test(ruletype) && isStashiOS) {
      rulepolicy = 'REJECT'
    }
    if (/reject-[^-]+-no-drop/i.test(rulepolicy) && !isLooniOS) {
      rulepolicy = rulepolicy.replace(/-no-drop/i, '')
    }
    rulepm = ruleBox[i].rulepm ? ruleBox[i].rulepm : ''
    rulepm = isLooniOS || isStashiOS ? '' : rulepm
    if (
      !/^(DOMAIN|DOMAIN-SUFFIX|DOMAIN-KEYWORD|DOMAIN-SET|DOMAIN-WILDCARD|IP-CIDR|IP-CIDR6|GEOIP|IP-ASN|SUBNET|DEST-PORT|SRC-PORT|SRC-IP|RULE-SET)$/i.test(
        ruletype
      ) ||
      !isSurgeiOS ||
      !/^REJECT(-\w+)?/i.test(rulepolicy)
    ) {
      rulepm = ''
    }
    if (rulepolicy == '') {
      notBuildInPolicy.push(ori)
    } else if (/^proxy$/i.test(rulepolicy) && modistatus == 'no' && (isSurgeiOS || isStashiOS)) {
      notBuildInPolicy.push(ori)
    } else if (!policyRegex.test(rulepolicy) && !/^proxy$/i.test(rulepolicy) && modistatus == 'no') {
      notBuildInPolicy.push(ori)
    } else if (/^in-port$/i.test(ruletype) && isSurgeiOS) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore + rulesni + rulepm)
    } else if (/^domain-wildcard$/i.test(ruletype) && (isSurgeiOS || isLooniOS)) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore + rulesni + rulepm)
    } else if (/^protocol$/i.test(ruletype) && (isLooniOS || isSurgeiOS)) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore)
    } else if (/^process-name$/i.test(ruletype) && (isLooniOS || isSurgeiOS)) {
      // Loon and Surge process rules are valid on macOS. Their iOS/tvOS
      // runtimes ignore them, but dropping a valid rule during conversion
      // would make the same module unusable on the corresponding Mac client.
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore)
    } else if (/^(?:domain-set|rule-set)$/i.test(ruletype) && (isSurgeiOS || isShadowrocket)) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore + rulesni + rulepm)
    } else if (
      /^(?:domain(-suffix|-keyword)?|ip(-asn|-cidr6?)|geoip|user-agent|url-regex|de?st-port)$/i.test(ruletype) &&
      !isStashiOS
    ) {
      rulevalue = /,/.test(rulevalue) && !/[()]/.test(rulevalue) ? '"' + rulevalue + '"' : rulevalue
      if (/^(url-regex|user-agent)$/i.test(ruletype) && !/^['"].*['"]$/.test(rulevalue)) {
        rulevalue = `"${rulevalue}"`
      }
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore + rulesni + rulepm)
    } else if (/^(?:and|or|not)$/i.test(ruletype) && !isStashiOS) {
      rules.push(ori)
    } else if (/^(?:and|or|not)$/i.test(ruletype) && isStashiOS) {
      rules.push(mark + noteK2 + '- ' + ori)
    } else if (/(?:^domain$|domain-suffix|domain-keyword|ip-|de?st-port|^user-agent$)/i.test(ruletype) && isStashiOS) {
      rules.push(mark + noteK2 + '- ' + ruletype + ',' + rulevalue + ',' + rulepolicy + rulenore)
    } else if (/src-port/i.test(ruletype) && (isSurgeiOS || isLooniOS)) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulepm)
    } else if (
      /src-ip|subnet|protocol|network|script|hostname-type|cellular-radio|device-name/i.test(ruletype) &&
      isSurgeiOS
    ) {
      rules.push(mark + noteK + ruletype + ',' + rulevalue + ',' + rulepolicy + rulepm)
    } else if (/url-regex/i.test(ruletype) && isStashiOS && /reject/i.test(rulepolicy)) {
      let Urx2Reject
      if (/DICT/i.test(rulepolicy)) {
        Urx2Reject = '-dict'
      } else if (/ARRAY/i.test(rulepolicy)) {
        Urx2Reject = '-array'
      } else if (/DROP|video/i.test(rulepolicy)) {
        Urx2Reject = '-200'
      } else if (/IMG$|TINYGIF$/i.test(rulepolicy)) {
        Urx2Reject = '-img'
      } else if (/REJECT$/i.test(rulepolicy)) {
        Urx2Reject = ''
      }

      URLRewrite.push(mark + noteK4 + '- >-' + noteKn6 + rulevalue + ' - reject' + Urx2Reject)
    } else {
      otherRule.push(ori)
    }
  } //for rule输出结束

  //reject redirect输出
  for (let i = 0; i < rwBox.length; i++) {
    noteK = rwBox[i].noteK ? '#' : ''
    mark = rwBox[i].mark ? rwBox[i].mark : ''
    rwtype = rwBox[i].rwtype
    rwptn = rwBox[i].rwptn
    rwvalue = rwBox[i].rwvalue

    switch (targetApp) {
      case 'loon-plugin':
      case 'shadowrocket-module':
        rwtype =
          isShadowrocket && /-video/.test(rwtype)
            ? 'reject-img'
            : isLooniOS && /-tinygif/.test(rwtype)
              ? 'reject-img'
              : rwtype
        URLRewrite.push(mark + noteK + normalizeTargetUrlPattern(rwptn) + ' ' + rwvalue + ' ' + rwtype)
        break

      case 'stash-stoverride':
        if (noteK != '#') {
          noteKn8 = '\n        '
          noteKn6 = '\n      '
          noteKn4 = '\n    '
          noteK4 = '    '
          noteK2 = '  '
        } else {
          noteKn8 = '\n#        '
          noteKn6 = '\n#      '
          noteKn4 = '\n#    '
          noteK4 = '#    '
          noteK2 = '#  '
        }
        URLRewrite.push(
          mark +
            noteK4 +
            '- >-' +
            noteKn6 +
            normalizeTargetUrlPattern(rwptn) +
            ' ' +
            rwvalue +
            ' ' +
            rwtype.replace(/-video|-tinygif/, '-img').replace(/^header$/, 'transparent')
        )
        break

      case 'surge-module':
        if (/(?:reject|302|307|header)$/.test(rwtype))
          URLRewrite.push(mark + noteK + normalizeTargetUrlPattern(rwptn) + ' ' + rwvalue + ' ' + rwtype)
        if (/reject-dict/.test(rwtype))
          MapLocal.push(
            mark +
              noteK +
              normalizeTargetUrlPattern(rwptn) +
              ' data-type=text data="{}" status-code=200 header="Content-Type:application/json"'
          )
        if (/reject-array/.test(rwtype))
          MapLocal.push(mark + noteK + normalizeTargetUrlPattern(rwptn) + ' data-type=text data="[]" status-code=200')
        if (/reject-200/.test(rwtype))
          MapLocal.push(mark + noteK + normalizeTargetUrlPattern(rwptn) + ' data-type=text data=" " status-code=200')
        if (/reject-(?:img|tinygif|video)/.test(rwtype))
          MapLocal.push(mark + noteK + normalizeTargetUrlPattern(rwptn) + ' data-type=tiny-gif status-code=200')
        break
    } //switch
  } //reject redirect输出for

  for (let i = 0; i < rwbodyBox.length; i++) {
    const { type, regex, value, mark = '', noteK = '' } = rwbodyBox[i]
    // Native Loon v2 rewrites carry their comment marker through `mark`.
    // Legacy [Body Rewrite] entries use `noteK`; both must remain disabled
    // when the caller keeps commented rules instead of deleting them.
    const comment = `${mark}${noteK ? '#' : ''}`
    if (isSurgeiOS || isShadowrocket) {
      BodyRewrite.push(`${comment}${type} ${normalizeTargetUrlPattern(regex)} ${value}`)
    } else if (isLooniOS) {
      let type2
      switch (type) {
        case 'http-request':
          type2 = 'request-body-replace-regex'
          break
        case 'http-response':
          type2 = 'response-body-replace-regex'
          break
        case 'http-request-jq':
          type2 = 'request-body-json-jq'
          break
        case 'http-response-jq':
          type2 = 'response-body-json-jq'
          break
      }
      URLRewrite.push(`${comment}${regex} ${type2} ${value}`)
    }
  }

  //headerRewrite输出
  for (let i = 0; i < rwhdBox.length; i++) {
    noteK = rwhdBox[i].noteK ? '#' : ''
    mark = rwhdBox[i].mark ? rwhdBox[i].mark : ''
    x = rwhdBox[i].x
    const isResponseHeaderRewrite = /^http-response\s/.test(x)
    switch (targetApp) {
      case 'surge-module':
      case 'shadowrocket-module':
        HeaderRewrite.push(mark + noteK + normalizeTargetRewriteLine(x))
        break

      case 'loon-plugin':
        x = x.replace(/^http-(request|response)\s+/, '')
        if (isResponseHeaderRewrite) {
          x = x.replace(/\sheader-/, ' response-header-')
        }
        URLRewrite.push(mark + noteK + x)
        break

      case 'stash-stoverride': {
        const disabledByMark = mark === '#'
        const stashMark = disabledByMark ? '' : mark
        if (disabledByMark) noteK = '#'
        if (noteK != '#') {
          noteKn8 = '\n        '
          noteKn6 = '\n      '
          noteKn4 = '\n    '
          noteK4 = '    '
          noteK2 = '  '
        } else {
          noteKn8 = '\n#        '
          noteKn6 = '\n#      '
          noteKn4 = '\n#    '
          noteK4 = '#    '
          noteK2 = '#  '
        }
        let hdtype = isResponseHeaderRewrite ? ' response-' : ' request-'
        x = x.replace(/^http-(?:request|response)\s+/, '').replace(/\s+header-/, hdtype)
        HeaderRewrite.push(stashMark + `${noteK4}- >-${noteKn6}` + x)
        break
      }
    } //headerRewrite输出结束
  } //for

  //host输出
  for (let i = 0; i < hostBox.length; i++) {
    noteK = hostBox[i].noteK ? '#' : ''
    mark = hostBox[i].mark ? hostBox[i].mark : ''
    hostdomain = hostBox[i].hostdomain
    hostvalue = hostBox[i].hostvalue
    ori = hostBox[i].ori
    const useInProxy = hostBox[i].useInProxy ?? useLocalHostItemForProxy
    const loonHostOptions = isLooniOS && useInProxy != null ? `, use-in-proxy=${useInProxy}` : ''
    if (isStashiOS) {
      otherRule.push(ori)
    } else if (isLooniOS && /script\s*:\s*/.test(hostvalue)) {
      otherRule.push(ori)
    } else if (isSurgeiOS || isShadowrocket || isLooniOS) {
      host.push(mark + noteK + hostdomain + ' = ' + hostvalue + loonHostOptions)
    }
  } //for

  //Mock输出
  for (let i = 0; i < mockBox.length; i++) {
    noteK = mockBox[i].noteK ? '#' : ''
    mark = mockBox[i].mark ? mockBox[i].mark : ''
    mockptn = mockBox[i].mockptn
    mocktype = mockBox[i].mocktype ? ' data-type=' + mockBox[i].mocktype : ''
    mockurl = mockBox[i].mockurl
      ? ' data="' + mockBox[i].mockurl + '"'
      : mocktype == ' data-type=text'
        ? ' data=""'
        : ''
    mockstatus = mockBox[i].mockstatus ? ' status-code=' + mockBox[i].mockstatus : ''

    switch (targetApp) {
      case 'surge-module':
        mockheader =
          mockBox[i].mockheader && !/&contentType=/.test(mockBox[i].mockheader)
            ? ' header="' + mockBox[i].mockheader + '"'
            : ''
        MapLocal.push(mark + noteK + normalizeTargetUrlPattern(mockptn) + mocktype + mockurl + mockstatus + mockheader)
        break

      case 'shadowrocket-module':
        mockheader =
          mockBox[i].mockheader && !/&contentType=/.test(mockBox[i].mockheader)
            ? ' header="' + mockBox[i].mockheader + '"'
            : ''
        MapLocal.push(mark + noteK + normalizeTargetUrlPattern(mockptn) + mocktype + mockurl + mockheader)
        break

      case 'loon-plugin':
        URLRewrite.push(
          mark +
            noteK +
            mockptn +
            ' mock-response-body' +
            mocktype +
            (mockBox[i].hasDataPath
              ? ` data-path=${quoteLoonInputValue(mockBox[i].datapath)}`
              : mockBox[i].hasData
                ? ` data=${quoteLoonInputValue(mockBox[i].data)}`
                : mockBox[i].mockurl
                  ? ` data-path=${quoteLoonInputValue(mockBox[i].mockurl)}`
                  : '') +
            mockstatus +
            (mockBox[i].mockbase64 ? ' mock-data-is-base64=true' : '')
        )
        break
    } //switch
  } //Mock输出for

  // Loon 3.5.1+ Rewrite v2：将旧版 URL Rewrite/Header Rewrite/Body Rewrite
  // 在语义可表达时升级为原生 Action。已经是 v2 的行保持原样；无法等价
  // 表达的旧语法也保留，并给出诊断，避免“转换成功但规则消失”。
  if (isLooniOS && URLRewrite.length > 0) {
    URLRewrite = upgradeLegacyLoonV2RewriteLines(URLRewrite)
  }

  //Panel输出
  if (isSurgeiOS && panelBox.length > 0) {
    for (let i = 0; i < panelBox.length; i++) {
      noteK = panelBox[i].noteK ? '#' : ''
      mark = panelBox[i].mark ? panelBox[i].mark : ''
      panelname = panelBox[i].panelname
      title = panelBox[i].title ? ', title=' + panelBox[i].title : ''
      content = panelBox[i].content ? ', content=' + panelBox[i].content : ''
      style = panelBox[i].style ? ',style=' + panelBox[i].style : ''
      scriptname = panelBox[i].scriptname
      updatetime = panelBox[i].updatetime ? ', update-interval=' + panelBox[i].updatetime : ''
      ori = panelBox[i].ori
      scriptname = reJsValue(njsnametarget || 'null', njsname, scriptname, ori, scriptname)
      Panel.push(mark + noteK + panelname + ' = ' + 'script-name=' + scriptname + title + content + style + updatetime)
    } //for
  } //panel输出结束

  //脚本输出
  let loonV2NativeIndex = 0
  const appendLoonV2NativeBefore = sourceNum => {
    if (!isLooniOS) return
    while (
      loonV2NativeIndex < loonV2NativeLines.length &&
      loonV2NativeLines[loonV2NativeIndex].num < sourceNum
    ) {
      script.push(loonV2NativeLines[loonV2NativeIndex].line)
      loonV2NativeIndex++
    }
  }

  if (!isStashiOS && jsBox.length > 0) {
    for (let i = 0; i < jsBox.length; i++) {
      appendLoonV2NativeBefore(jsBox[i].num)
      noteK = jsBox[i].noteK ? '#' : ''
      mark = jsBox[i].mark ? jsBox[i].mark : ''
      jstype = jsBox[i].jstype
      jsptn = /generic|event|dns|rule|network-changed/.test(jstype) ? '' : jsBox[i].jsptn
      jsptn = normalizeTargetUrlPattern(jsptn)
      jsptn = isLooniOS && jsptn ? ' ' + jsptn : jsptn
      if (/,/.test(jsptn) && isSurgeiOS) jsptn = '"' + jsptn + '"'
      if ((isSurgeiOS || isShadowrocket) && jsptn != '') jsptn = ', pattern=' + jsptn
      jsname = jsBox[i].jsname
      img = jsBox[i].img ? ', img-url=' + jsBox[i].img : ''
      eventname = jsBox[i].eventname ? ', event-name=' + jsBox[i].eventname : ', event-name=network-changed'
      jstype =
        isLooniOS && /event/.test(jstype)
          ? 'network-changed'
          : !isLooniOS && /network-changed/.test(jstype)
            ? 'event'
            : jstype
      jsurl = jsBox[i].jsurl
      const hasRequiresBodyOption = jsBox[i].rebody !== '' && jsBox[i].rebody != null
      rebody = jsBox[i].rebody ? istrue(jsBox[i].rebody) : ''
      proto = jsBox[i].proto ? istrue(jsBox[i].proto) : ''
      engine = jsBox[i].engine ? jsBox[i].engine : ''
      jsenable = jsBox[i].jsenable ? jsBox[i].jsenable : ''
      size = jsBox[i].size ? jsBox[i].size : ''
      ability = jsBox[i].ability ? ', ability=' + jsBox[i].ability : ''
      updatetime = jsBox[i].updatetime ? ', script-update-interval=' + jsBox[i].updatetime : ''
      cronexp = jsBox[i].cronexp ? jsBox[i].cronexp.replace(/"/g, '') : null
      wakesys = jsBox[i].wakesys ? ', wake-system=' + jsBox[i].wakesys : ''
      timeout = jsBox[i].timeout ? jsBox[i].timeout : ''
      jsarg = jsBox[i].jsarg ? jsBox[i].jsarg : ''
      ori = jsBox[i].ori
      let scriptPrefix = ''

      jsarg = reJsValue(nArgTarget || 'null', nArg, jsname, ori, jsarg)
        .replace(/t;amp;/g, '&')
        .replace(/t;add;/g, '+')
      jsarg = normalizeScriptArgument(jsarg, targetApp)

      cronexp = reJsValue(nCron || 'null', ncronexp, jsname, ori, cronexp)
      cronexp = normalizeTemplateValue(cronexp, targetApp)

      cronexp = formatCronexp(cronexp, targetApp)

      jsname = reJsValue(njsnametarget || 'null', njsname, jsname, ori, jsname)
      if (isLooniOS && jsBox[i].namePrefix && !jsname.startsWith(jsBox[i].namePrefix)) {
        jsname = jsBox[i].namePrefix + jsname
      }

      timeout = reJsValue(timeoutt || 'null', timeoutv, jsname, ori, timeout)

      engine = reJsValue(enginet || 'null', enginev, jsname, ori, engine)
      jsenable = normalizeTemplateValue(jsenable, targetApp)
      scriptPrefix = isSurgeiOS || isShadowrocket ? getSurgeRuleTogglePrefix(jsenable) : ''

      // 旧式 Script 行历史上常把 binary-body-mode 用作“读取完整 body”的隐含标记。
      // Loon v2 则明确区分两个参数，必须保留其显式语义，不在这里猜测。
      if (isSurgeiOS && proto === true && /request|response/.test(jstype) && !jsBox[i].loonV2) {
        if (!hasRequiresBodyOption) rebody = true
        if (!engine) engine = 'webview'
      }

      switch (targetApp) {
        case 'surge-module':
        case 'shadowrocket-module':
        case 'loon-plugin':
          if (!isLooniOS) {
            rebody = rebody ? ', requires-body=' + rebody : ''
            proto = proto ? ', binary-body-mode=' + proto : ''
            size = size ? ', max-size=' + size : ''
            timeout = timeout ? ', timeout=' + timeout : ''
            engine = engine && isSurgeiOS ? ', engine=' + engine : ''
            jsenable = jsenable && isLooniOS ? ', enable=' + jsenable : ''
            if (jsarg != '' && /,/.test(jsarg) && !/^".+"$/.test(jsarg) && !isLoonArgumentContainer(jsarg))
              jsarg = ', argument="' + jsarg + '"'
            if (jsarg != '' && (!/,/.test(jsarg) || /^".+"$/.test(jsarg) || isLoonArgumentContainer(jsarg)))
              jsarg = ', argument=' + jsarg
          }

          if (/generic/.test(jstype) && isShadowrocket) {
            otherRule.push(ori)
          } else if (isLooniOS && /request|response|network-changed|generic|event|cron/.test(jstype)) {
            const conversion = formatLegacyScriptAsLoonV2({
              mark,
              noteK,
              jstype,
              jsptn,
              jsurl,
              jsname,
              img,
              tilesicon,
              jsarg,
              rebody,
              proto,
              timeout,
              jsenable,
              cronexp,
              eventname,
              engine,
              size,
              ability,
              updatetime,
              wakesys,
              warnings: [],
            })
            if (conversion.line) script.push(conversion.line)
            if (conversion.warnings?.length > 0) {
              conversion.warnings.forEach(warning => loonV2Warnings.push(`${ori} → ${warning}`))
            }
            if (conversion.unsupported) otherRule.push(`${ori} [Loon v2: ${conversion.unsupported}]`)
          } else if (/request|response|generic/.test(jstype) && (isSurgeiOS || isShadowrocket)) {
            ;/^generic\s/.test(ori) && !loonV2NormalizedLines.has(ori)
              ? otherRule.push(ori)
              : script.push(
                  mark +
                    noteK +
                    scriptPrefix +
                    jsname +
                    ' = type=' +
                    jstype +
                    jsptn +
                    ', script-path=' +
                    jsurl +
                    rebody +
                    proto +
                    engine +
                    size +
                    ability +
                    updatetime +
                    timeout +
                    jsarg
                )
          } else if (jstype == 'event' && (isSurgeiOS || isShadowrocket)) {
            script.push(
              mark +
                noteK +
                scriptPrefix +
                jsname +
                ' = type=' +
                jstype +
                eventname +
                ', script-path=' +
                jsurl +
                ability +
                engine +
                updatetime +
                timeout +
                jsarg
            )
          } else if (jstype == 'cron' && (isSurgeiOS || isShadowrocket)) {
            script.push(
              mark +
                noteK +
                scriptPrefix +
                jsname +
                ' = type=' +
                jstype +
                ', cronexp=' +
                cronexp +
                ', script-path=' +
                jsurl +
                updatetime +
                engine +
                timeout +
                wakesys +
                jsarg
            )
          } else if (/dns|rule/.test(jstype) && (isSurgeiOS || isShadowrocket)) {
            script.push(
              mark +
                noteK +
                scriptPrefix +
                jsname +
                ' = type=' +
                jstype +
                ', script-path=' +
                jsurl +
                updatetime +
                engine +
                timeout +
                jsarg
            )
          } else {
            otherRule.push(ori)
          }
          break
      } //switch
    } //脚本输出for
  } //不是Stash的脚本输出

  // Loon 目标保留原生 Script v2，确保官方支持的复合条件和 with 选项不被旧语法截断。
  // 同时把它插回源文件相对位置，避免与旧式 Script 混排时改变匹配顺序。
  if (isLooniOS) {
    while (loonV2NativeIndex < loonV2NativeLines.length) {
      script.push(loonV2NativeLines[loonV2NativeIndex].line)
      loonV2NativeIndex++
    }
  }

  if (isStashiOS && jsBox.length > 0) {
    //处理脚本名字
    let urlMap = {}

    for (let i = 0; i < jsBox.length; i++) {
      let url = jsBox[i].jsurl
      jsBox[i].jsname = jsBox[i].jsname + '_' + jsBox[i].num

      if (urlMap[url]) {
        jsBox[i].jsname = urlMap[url]
      } else {
        urlMap[url] = jsBox[i].jsname
      }
    }

    for (let i = 0; i < jsBox.length; i++) {
      const stashEnable = `${jsBox[i].jsenable ?? ''}`.trim()
      const stashDynamicEnable = jsBox[i].loonV2 && stashEnable && !/^(true|false)$/i.test(stashEnable)
      const stashDisabled = /^(false|0|off|no)$/i.test(stashEnable) || stashDynamicEnable
      const stashCommented = jsBox[i].noteK == '#' || stashDisabled
      if (!stashCommented) {
        noteKn8 = '\n        '
        noteKn6 = '\n      '
        noteKn4 = '\n    '
        noteK4 = '    '
        noteK2 = '  '
      } else {
        noteKn8 = '\n#        '
        noteKn6 = '\n#      '
        noteKn4 = '\n#    '
        noteK4 = '#    '
        noteK2 = '#  '
      }
      jstype = jsBox[i].jstype.replace(/http-/, '')
      mark = jsBox[i].mark ? jsBox[i].mark : ''
      jsptn = jsBox[i].jsptn
      jsname = jsBox[i].jsname
      jsurl = jsBox[i].jsurl
      rebody = jsBox[i].rebody ? noteKn6 + 'require-body: ' + istrue(jsBox[i].rebody) : ''
      proto = jsBox[i].proto ? noteKn6 + 'binary-mode: ' + istrue(jsBox[i].proto) : ''
      size = jsBox[i].size ? noteKn6 + 'max-size: ' + jsBox[i].size : ''
      cronexp = jsBox[i].cronexp ? jsBox[i].cronexp.replace(/"/g, '') : null
      timeout = jsBox[i].timeout ? jsBox[i].timeout : ''
      jsarg = jsBox[i].jsarg ? jsBox[i].jsarg.replace(/^"(.+)"$/, '$1') : ''
      tilesicon = jsBox[i].tilesicon ? jsBox[i].tilesicon : ''
      tilescolor = jsBox[i].tilescolor ? jsBox[i].tilescolor : ''
      ori = jsBox[i].ori

      tilescolor = reJsValue(nTilesTarget || 'null', ntilescolor, jsname, ori, tilescolor).replace(/@/g, '#')

      jsarg = reJsValue(nArgTarget || 'null', nArg, jsname, ori, jsarg)
        .replace(/t;amp;/g, '&')
        .replace(/t;add;/g, '+')

      const legacyLoonObjectKeys = getLoonObjectArgumentKeys(jsarg)
      const stashObjectKeys = legacyLoonObjectKeys.filter(key => /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key))
      if (isStashiOS && legacyLoonObjectKeys.length > 0) {
        if (stashObjectKeys.length !== legacyLoonObjectKeys.length) {
          targetCompatibilityWarnings.push(
            `Stash 参数名必须以字母开头且只包含字母、数字和下划线（最多 64 位）；未转换脚本参数：${legacyLoonObjectKeys.join(', ')}`
          )
        } else {
          stashObjectKeys.forEach(key => stashArgumentKeys.add(key))
          jsarg = `{${stashObjectKeys.map(key => `${JSON.stringify(key)}:\${args.${key}|json}`).join(',')}}`
        }
      }

      if (jsBox[i].loonV2ObjectArgument) {
        const pairs = parseSurgeTemplateArgumentPairs(jsarg)
        if (pairs.length > 0) {
          jsarg = pairs.map(({ scriptKey, templateKey }) => {
            const item = sgArg.find(item => item.key === templateKey)
            const value = unwrapLoonV2String(splitTopLevel(item?.value || '', ',')[0]) ?? getArgumentDefaultValue(item)
            return `${scriptKey}=${encodeURIComponent(value)}`
          }).join('&')
        }
      }

      cronexp = reJsValue(nCron || 'null', ncronexp, jsname, ori, cronexp)

      jsname = reJsValue(njsnametarget || 'null', njsname, jsname, ori, jsname)

      timeout = reJsValue(timeoutt || 'null', timeoutv, jsname, ori, timeout)

      engine = reJsValue(enginet || 'null', enginev, jsname, ori, engine)

      jsarg =
        jsarg && jstype == 'generic'
          ? noteKn4 + 'argument: |-' + noteKn6 + jsarg
          : jsarg && jstype != 'generic'
            ? noteKn6 + 'argument: |-' + noteKn8 + jsarg
            : ''

      timeout =
        timeout && jstype == 'generic'
          ? noteKn4 + 'timeout: ' + timeout
          : timeout && jstype != 'generic'
            ? noteKn6 + 'timeout: ' + timeout
            : ''

      if (/request|response/.test(jstype)) {
        script.push(
          mark +
            noteK4 +
            '- match: ' +
            jsptn +
            noteKn6 +
            'name: "' +
            jsname +
            '"' +
            noteKn6 +
            'type: ' +
            jstype +
            rebody +
            size +
            proto +
            timeout +
            jsarg
        )
        if (!stashDisabled) {
          providers.push(`${noteK2}"` + jsname + '":' + `${noteKn4}url: ` + jsurl + `${noteKn4}interval: 86400`)
        }
      }
      if (jstype == 'cron') {
        cron.push(mark + `${noteK4}- name: "` + jsname + `"${noteKn6}cron: ` + cronexp + `${timeout}` + jsarg)
        if (!stashDisabled) {
          providers.push(`${noteK2}"` + jsname + '":' + `${noteKn4}url: ` + jsurl + `${noteKn4}interval: 86400`)
        }
      }
      if (jstype == 'generic') {
        ;/^generic\s/.test(ori) && !loonV2NormalizedLines.has(ori)
          ? otherRule.push(ori)
          : tiles.push(
              mark +
                `${noteK2}- name: "${jsname}"${noteKn4}interval: 3600${noteKn4}title: "${jsname}"${noteKn4}icon: "${tilesicon}"${noteKn4}backgroundColor: "${tilescolor}"${timeout}${jsarg}`
            )
        ;/^generic\s/.test(ori) && !loonV2NormalizedLines.has(ori)
          ? ''
          : !stashDisabled && providers.push(`${noteK2}"${jsname}":${noteKn4}url: ${jsurl}${noteKn4}interval: 86400`)
      }
      if (/network-changed|event|rule|dns/i.test(jstype)) {
        otherRule.push(
          jsBox[i].loonV2 ? `${ori} [Loon v2: Stash 不支持该触发器]` : ori
        )
      }
    } //for循环
  } //是Stash的脚本输出

  //输出内容
  switch (targetApp) {
    case 'surge-module':
    case 'shadowrocket-module':
    case 'loon-plugin':
      modInfo = (modInfo[0] || '') && `${modInfo.join('\n')}`

      loonArg = (loonArg[0] || '') && `[Argument]\n${loonArg.join('\n')}`

      rules = (rules[0] || '') && `[Rule]\n${rules.join('\n')}`

      Panel = (Panel[0] || '') && `[Panel]\n${Panel.join('\n\n')}`

      URLRewrite = (URLRewrite[0] || '') && Rewrite + `\n${URLRewrite.join('\n')}`

      HeaderRewrite = (HeaderRewrite[0] || '') && `[Header Rewrite]\n${HeaderRewrite.join('\n')}`

      BodyRewrite = (BodyRewrite[0] || '') && `[Body Rewrite]\n${BodyRewrite.join('\n')}`

      MapLocal = (MapLocal[0] || '') && `[Map Local]\n${MapLocal.join('\n\n')}`

      host = (host[0] || '') && `[Host]\n${host.join('\n')}`

      script = (script[0] || '') && `[Script]\n${script.join('\n\n')}`

      if (isLooniOS) {
        MITM = hnBox.length > 0 ? `[MITM]\n${hn2name} = ` + hnBox : ''
        fheBox.length > 0 && General.push('force-http-engine-hosts = ' + fheBox)
        skipBox.length > 0 && General.push('skip-proxy = ' + skipBox)
        realBox.length > 0 && General.push('real-ip = ' + realBox)
        General = (General[0] || '') && `[General]\n${General.join('\n\n')}`
      }

      if (isSurgeiOS || isShadowrocket) {
        MITM = hnBox.length > 0 ? `[MITM]\n${hn2name} = ${hnaddMethod} ` + hnBox : ''
        fheBox.length > 0 && General.push(`force-http-engine-hosts = ${fheaddMethod} ` + fheBox)
        skipBox.length > 0 && General.push(`skip-proxy = ${skipaddMethod} ` + skipBox)
        realBox.length > 0 && General.push(`always-real-ip = ${realaddMethod} ` + realBox)
        General = (General[0] || '') && `[General]\n${General.join('\n\n')}`
      }

      body = `${modInfo}

${loonArg}

${General}

${rules}

${URLRewrite}

${HeaderRewrite}

${BodyRewrite}

${MapLocal}

${Panel}

${host}

${script}

${MITM}

`
      break

    case 'stash-stoverride':
      modInfo = (modInfo[0] || '') && `${modInfo.join('\n')}`

      tiles = (tiles[0] || '') && `tiles:\n${tiles.join('\n\n')}`

      MITM = hnBox.length > 0 ? '  mitm:\n    - "' + hnBox + '"' : ''

      force = fheBox.length > 0 ? '  force-http-engine:\n    - "' + fheBox + '"' : ''

      rules = (rules[0] || '') && `rules:\n${rules.join('\n')}`

      URLRewrite = (URLRewrite[0] || '') && `  url-rewrite:\n${URLRewrite.join('\n')}`

      HeaderRewrite = (HeaderRewrite[0] || '') && `  header-rewrite:\n${HeaderRewrite.join('\n')}`
      script = (script[0] || '') && `  script:\n${script.join('\n\n')}`

      let StashBodyRewrite = []
      for (let i = 0; i < rwbodyBox.length; i++) {
        const { type, regex, value, stashValue, mark = '', noteK = '' } = rwbodyBox[i]
        const line = `${normalizeTargetUrlPattern(regex)} ${type.replace(/^http-/, '').replace(/^(request|response)$/, '$1-replace-regex')} ${
          stashValue ?? value.replace(/^"(.+)"$/, '$1').replace(/^'(.+)'$/, '$1')
          //.split(' ')
          //.map(i => i.replace(/^"(.+)"$/, '$1').replace(/^'(.+)'$/, '$1'))
          //.join(' ')
        }`
        const disabled = noteK === '#' || mark === '#'
        StashBodyRewrite.push(
          disabled
            ? `    # - >-\n    #   ${line}`
            : `${mark}    - >-\n      ${line}`
        )
      }
      if (StashBodyRewrite.length > 0) {
        StashBodyRewrite = `  body-rewrite:\n${StashBodyRewrite.join('\n')}`
      }

      if (
        StashBodyRewrite.length > 0 ||
        URLRewrite.length > 0 ||
        script.length > 0 ||
        HeaderRewrite.length > 0 ||
        MITM.length > 0 ||
        force.length > 0
      ) {
        httpFrame = `http:

${force}

${MITM}

${HeaderRewrite}

${URLRewrite}

${StashBodyRewrite}

${script}
`
      }

      providers = [...new Set(providers)]

      cron = (cron[0] || '') && `cron:\n  script:\n${cron.join('\n')}`

      providers = (providers[0] || '') && `script-providers:\n${providers.join('\n')}`

      const stashArgumentDefinitions = formatStashArgumentDefinitions([...stashArgumentKeys])

      body = `${modInfo}

${stashArgumentDefinitions}

${rules}

${httpFrame}

${tiles}

${cron}

${providers}

`
      break
  } //输出内容结束
  body = body.replace(/\n{2,}/g, '\n\n')
  const surgeTemplateKeys =
    isSurgeiOS || isShadowrocket
      ? new Set([...body.matchAll(/\{\{\{([^{}]+)\}\}\}/g)].map(item => item[1].trim()).filter(Boolean))
      : new Set()
  if (isStashiOS && sgArg.length > 0) {
    body = body.replaceAll('{{{', '{').replaceAll('}}}', '}')
    for (let i = 0; i < sgArg.length; i++) {
      let e = '{' + sgArg[i].key + '}'
      let r = sgArg[i].value.split(',')[0]
      body = body.replaceAll(e, r)
    } //for
  } else if (isSurgeiOS || isShadowrocket) {
    body = body.replaceAll('{{{', '{').replaceAll('}}}', '}')
    for (let i = 0; i < sgArg.length; i++) {
      let e = '{' + sgArg[i].key + '}'
      let r = '{{{' + sgArg[i].key + '}}}'
      body = body.replaceAll(e, r)
    } //for
    for (const key of surgeTemplateKeys) {
      // Only wrap a standalone single-brace token. A triple-brace token
      // already contains the same `{key}` substring and must not be wrapped twice.
      body = wrapStandaloneTemplateToken(body, key)
    }
  } else if (isLooniOS) {
    body = body.replaceAll('{{{', '{').replaceAll('}}}', '}')
  }

  eval(evJsmodi)
  eval(evUrlmodi)

  const loonV2WarningText =
    loonV2Warnings.length > 0 ? `Loon v2 转换提示:\n${loonV2Warnings.join('\n')}` : ''

  const targetCompatibilityWarningText =
    targetCompatibilityWarnings.length > 0
      ? `跨目标转换提示:\n${targetCompatibilityWarnings.join('\n')}`
      : ''

  otherRule = (otherRule[0] || '') && `${app}不支持以下内容:\n${otherRule.join('\n')}`

  notBuildInPolicy =
    (notBuildInPolicy[0] || '') && `不是${app}内置策略且未指定策略的规则:\n${notBuildInPolicy.join('\n')}`

  shNotify(otherRule)
  shNotify(loonV2WarningText)
  shNotify(targetCompatibilityWarningText)
  shNotify(notBuildInPolicy)

  if (openMsgHtml) {
    result = {
      body: (
        JS_NAME +
        '\n\n' +
        inBox +
        '\n\n' +
        outBox +
        '\n\n' +
        otherRule +
        '\n\n' +
        loonV2WarningText +
        '\n\n' +
        notBuildInPolicy
      ).replace(
        /\n{2,}/g,
        '\n\n'
      ),
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    }
    $.isQuanX() ? (result.status = 'HTTP/1.1 200') : (result.status = 200)
    done($.isQuanX() ? result : { response: result })
  } else {
    result = {
      body: body,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    }
    $.isQuanX() ? (result.status = 'HTTP/1.1 200') : (result.status = 200)
    done($.isQuanX() ? result : { response: result })
  }
})().catch(e => {
  const errorMessage = e?.message || String(e)
  noNtf == false
    ? $.msg(JS_NAME, `${notifyName}：${errorMessage}\n${url}`, '', 'https://t.me/zhetengsha_group')
    : $.log(errorMessage)

  result = {
    body: `${notifyName}：${errorMessage}\n\n\n\n\n\nScript Hub 重写转换: ❌  可自行翻译错误信息或复制错误信息后点击通知进行反馈
`,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST,GET,OPTIONS,PUT,DELETE',
      'Access-Control-Allow-Headers': 'Origin, X-Requested-With, Content-Type, Accept',
    },
  }
  $.isQuanX() ? (result.status = 'HTTP/1.1 500') : (result.status = 500)
  done($.isQuanX() ? result : { response: result })
})

function isLpxSource(sourceUrl) {
  return /\.lpx(?:[?#]|$)/i.test(String(sourceUrl ?? ''))
}

function hasReadableLoonPluginHeader(source) {
  return /(?:^|\r?\n)\s*#!(?!error(?:\s|=))[a-z][\w-]*\s*=/i.test(String(source ?? ''))
}

//判断是否被注释
function isNoteK(x) {
  return /^#/.test(x) ? '#' : ''
}

function hasKeyword(list, line) {
  return list?.some(item => item.trim() && line.includes(item.trim()))
}

// Disabled rewrite/script lines are rules in their own right, not comments
// annotating the next active rule. Keep them from being re-attached by the
// legacy mark mechanism when del=false preserves them in the output.
function isCommentedRuleLine(line) {
  const source = `${line ?? ''}`.trim().replace(/^#\s*/, '')
  if (!source) return false
  return (
    /^(?:request|response)\s+if\b/i.test(source) ||
    /^(?:cron|network-changed|generic)\s+(?:if\b|then\b)/i.test(source) ||
    /^http-(?:request|response)(?:-jq)?\s+/i.test(source) ||
    /^(?:\^|https?:\/\/).+\s+url\s+/i.test(source) ||
    /\s+url\s+(?:reject|302|307|header|(?:request|response)-)/i.test(source) ||
    /\s+(?:request|response)-(?:header|body)(?:-json)?(?:-jq)?\s+/i.test(source)
  )
}

//获取当前内容的注释
function getMark(index, obj) {
  // `del=true` removes commented entries before parsing. Do not re-attach the
  // raw source comment as a mark to the following active Rewrite/Script entry.
  if (delNoteSc) return ''

  const previous = obj[index - 1]
  let mark = previous?.match(/^#(?!!)/) && !isCommentedRuleLine(previous) ? previous + '\n' : ''
  // let mark = ''

  // for (let i = index - 1; i >= 0; i--) {
  //   const line = obj[i].trim()

  //   if (/(^#(?!!)|^\s*$)/.test(line)) {
  //     mark = line + '\n' + mark
  //   } else {
  //     break
  //   }
  // }

  return mark
}

function getArgArr(str) {
  let arr = str.split('+')
  return arr.map(item => item.replace(/➕/g, '+'))
}

function stripWrapQuote(str) {
  str = `${str ?? ''}`.trim()
  return /^".*"$/.test(str) || /^'.*'$/.test(str) ? str.slice(1, -1) : str
}

function findLoonV2ClosingParen(str, openIndex) {
  let quote = ''
  let escaped = false
  let depth = 0
  for (let i = openIndex; i < str.length; i++) {
    const char = str[i]
    if (quote) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      continue
    }
    if (char === '(') {
      depth++
    } else if (char === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function splitLoonV2TopLevel(str, sep = ',') {
  const arr = []
  let current = ''
  let quote = ''
  let regex = false
  let regexClass = false
  let escaped = false
  let braceDepth = 0
  let bracketDepth = 0
  let parenDepth = 0
  for (let i = 0; i < str.length; i++) {
    const char = str[i]
    if (quote) {
      current += char
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (regex) {
      current += char
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '[') regexClass = true
      else if (char === ']') regexClass = false
      else if (char === '/' && !regexClass) regex = false
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      current += char
      continue
    }
    if (char === '/' && /(?:^|\(|,|\[)\s*$/.test(str.slice(0, i))) {
      regex = true
      current += char
      continue
    }
    if (char === '{') braceDepth++
    if (char === '}') braceDepth = Math.max(0, braceDepth - 1)
    if (char === '[') bracketDepth++
    if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    if (char === '(') parenDepth++
    if (char === ')') parenDepth = Math.max(0, parenDepth - 1)
    if (char === sep && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      arr.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  arr.push(current.trim())
  return arr
}

function splitFirstLoonV2TopLevel(str, sep) {
  const parts = splitLoonV2TopLevel(str, sep)
  return [parts[0] || '', parts.slice(1).join(sep).trim()]
}

function findLoonV2MatchingParen(str, openIndex) {
  let quote = ''
  let regex = false
  let regexClass = false
  let escaped = false
  let depth = 0
  for (let i = openIndex; i < str.length; i++) {
    const char = str[i]
    if (quote) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (regex) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === '[') {
        regexClass = true
      } else if (char === ']') {
        regexClass = false
      } else if (char === '/' && !regexClass) {
        regex = false
      }
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      continue
    }
    if (char === '/' && /(?:~=|==|!=)\s*$/.test(str.slice(0, i))) {
      regex = true
      continue
    }
    if (char === '(') {
      depth++
    } else if (char === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function stripLoonV2OuterParentheses(value) {
  let result = `${value ?? ''}`.trim()
  while (result.startsWith('(')) {
    const closing = findLoonV2MatchingParen(result, 0)
    if (closing !== result.length - 1) break
    result = result.slice(1, -1).trim()
  }
  return result
}

function unwrapLoonV2String(value) {
  const raw = `${value ?? ''}`.trim()
  if (raw.length < 2) return null
  const quote = raw[0]
  if (!['"', "'", '`'].includes(quote) || raw[raw.length - 1] !== quote) return null
  const body = raw.slice(1, -1)

  // 双引号字符串遵循 JSON 转义；Loon 的单引号字符串兼容常见的 JS 转义。
  if (quote === '"') {
    try {
      return JSON.parse(raw)
    } catch (e) {
      return null
    }
  }
  if (quote === '`') return body
  return body
    .replace(/\\(["'`\\])/g, '$1')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
}

function readLoonV2FixedString(value, field, allowComma = false) {
  const result = unwrapLoonV2String(`${value ?? ''}`.trim())
  if (result == null) return { reason: `${field} 必须是固定字符串` }
  if (/[\r\n]/.test(result)) return { reason: `${field} 不能包含换行` }
  if (!allowComma && result.includes(',')) return { reason: `${field} 不能包含逗号，旧格式无法无损表示` }
  return { value: result }
}

function readLoonV2Regex(value) {
  const raw = `${value ?? ''}`.trim()
  if (!raw.startsWith('/')) return { reason: 'URL 条件右值必须是正则字面量' }

  let escaped = false
  let regexClass = false
  let closing = -1
  for (let i = 1; i < raw.length; i++) {
    const char = raw[i]
    if (char === '/' && !escaped && !regexClass) {
      closing = i
      break
    }
    if (escaped) {
      escaped = false
    } else if (char === '\\') {
      escaped = true
    } else if (char === '[') {
      regexClass = true
    } else if (char === ']') {
      regexClass = false
    }
  }
  if (closing === -1) return { reason: 'URL 正则缺少结束分隔符 /' }

  const pattern = raw.slice(1, closing)
  const flags = raw.slice(closing + 1).trim()
  if (/[&|]|\$\{/.test(flags)) {
    return { reason: 'URL 条件包含方法、状态码、Header 或额外逻辑条件，当前无法等价转换' }
  }
  if (!/^[ims]*$/.test(flags) || new Set(flags).size !== flags.length) {
    return { reason: '仅支持 Loon v2 的 i、m、s 正则标记' }
  }
  if (/[\r\n]/.test(pattern)) {
    return { reason: 'URL 正则不能跨行，当前旧格式解析器按行解析' }
  }

  const modifiers = flags
    .split('')
    .map(flag => flag)
    .join('')
  return { pattern: modifiers ? `(?${modifiers})${pattern}` : pattern }
}

function normalizeLoonV2Template(value, targetApp) {
  const raw = `${value ?? ''}`.trim()
  const matched = raw.match(/^\$\{([^{}]+)\}$/)
  if (!matched) return null
  const key = matched[1].trim()
  return targetApp == 'surge-module' || targetApp == 'shadowrocket-module' ? `{{{${key}}}}` : `{${key}}`
}

function normalizeLoonV2Boolean(value, targetApp) {
  const raw = `${value ?? ''}`.trim()
  const template = normalizeLoonV2Template(raw, targetApp)
  if (template) return template
  if (/^(true|false)$/i.test(raw)) return raw.toLowerCase()
  return null
}

function normalizeLoonV2Timeout(value, targetApp) {
  const raw = `${value ?? ''}`.trim()
  const template = normalizeLoonV2Template(raw, targetApp)
  if (template) return template
  const scalar = unwrapLoonV2String(raw) ?? raw
  if (!/^\+?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:e[+-]?\d+)?$/i.test(scalar)) return null
  if (!Number.isFinite(Number(scalar)) || Number(scalar) <= 0) return null
  return scalar
}

function normalizeLoonV2Argument(value, targetApp) {
  const raw = `${value ?? ''}`.trim()
  if (!raw) return ''

  const stringValue = unwrapLoonV2String(raw)
  if (stringValue != null) return JSON.stringify(stringValue)

  if (/^\{[\s\S]*\}$/.test(raw)) {
    const keys = splitLoonV2TopLevel(raw.slice(1, -1))
      .filter(Boolean)
      .map(item => item.match(/^\$\{([^{}]+)\}$/)?.[1]?.trim() || '')
    if (keys.length === 0 || keys.some(key => !key)) return null
    if (new Set(keys).size !== keys.length) return null
    if (targetApp === 'stash-stoverride') return JSON.stringify(keys.map(key => `${encodeURIComponent(key)}={${key}}`).join('&'))
    return `[${keys.map(key => `{${key}}`).join(',')}]`
  }

  return null
}

function parseLoonV2UrlCondition(condition) {
  const source = stripLoonV2OuterParentheses(condition)
  const regexMatched = source.match(/^\$\{\s*url\s*\}\s*~=\s*([\s\S]+)$/i)
  if (regexMatched) {
    const rawRegex = regexMatched[1].trim()
    const alias = rawRegex.match(/\s+as\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/i)
    const regex = alias ? rawRegex.slice(0, alias.index).trim() : rawRegex
    const result = readLoonV2Regex(regex)
    if (result.reason) return result
    return alias ? { ...result, captureAlias: alias[1] } : result
  }

  const equalMatched = source.match(/^\$\{\s*url\s*\}\s*==\s*([\s\S]+)$/i)
  if (equalMatched) {
    const url = unwrapLoonV2String(equalMatched[1])
    if (url == null) return { reason: 'URL 等值条件右值必须是字符串' }
    if (!url || /[\r\n]/.test(url)) return { reason: 'URL 等值条件不能是空字符串或跨行字符串' }
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return { pattern: `^${escaped}$` }
  }

  return { reason: '当前只转换单一 ${url} ~= /正则/ 或 ${url} == "URL" 条件' }
}

function normalizeLoonV2Replacement(value, captureAlias, targetApp) {
  let normalized = `${value ?? ''}`
  let unresolvedCapture = ''
  normalized = normalized.replace(/\$\{\s*([A-Za-z_][A-Za-z0-9_]*)\.(\d+)\s*\}/g, (match, alias, index) => {
    if (!captureAlias || alias !== captureAlias) {
      unresolvedCapture = alias
      return match
    }
    return `$${index}`
  })
  if (unresolvedCapture) {
    return { reason: `替换值引用了未声明的 Loon 捕获别名：${unresolvedCapture}` }
  }

  if (targetApp === 'surge-module' || targetApp === 'shadowrocket-module') {
    // 交给输出阶段统一将已声明的模块参数提升为 {{{name}}}，避免与
    // sgArg 的最终归一化重复套用占位符。
    normalized = normalized.replace(/\$\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}/g, '{$1}')
  }
  return { value: normalized }
}

function parseLoonV2Options(value) {
  const options = []
  const seen = new Set()
  const source = `${value ?? ''}`.trim()
  if (!source) return { options }

  const parts = splitLoonV2TopLevel(source)
  if (parts.some(item => !item)) return { reason: 'with 选项不能有空字段或尾随逗号' }
  for (const item of parts) {
    const [rawKey, rawValue] = splitFirstLoonV2TopLevel(item, '=')
    const key = rawKey.trim()
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key) || !rawValue || seen.has(key)) {
      return { reason: `with 中的字段无效或重复：${key || item}` }
    }
    seen.add(key)
    options.push({ key, value: rawValue.trim() })
  }
  return { options }
}

function normalizeLoonV2ScriptLine(line, targetApp) {
  const source = `${line ?? ''}`.trim()
  if (!source || /^(#|;|\/\/)/.test(source)) return null

  const typeMatch = source.match(/^(request|response|cron|network-changed|generic)\b/i)
  if (!typeMatch) return null
  const type = typeMatch[1].toLowerCase()
  const actionMatch = /\bthen\s+script\s*\(/i.exec(source)
  // 没有 v2 Action 的旧语法交给原有解析器处理。
  if (!actionMatch) return null

  if (!['surge-module', 'shadowrocket-module', 'loon-plugin', 'stash-stoverride'].includes(targetApp)) {
    return { unsupported: true, reason: `当前目标不支持 Loon v2 转换：${targetApp || '未知目标'}` }
  }
  if (type === 'generic' && targetApp === 'shadowrocket-module') {
    return { unsupported: true, reason: 'Shadowrocket 没有 Generic/Tile Script 等价输出' }
  }

  const openIndex = source.indexOf('(', actionMatch.index)
  const closeIndex = findLoonV2ClosingParen(source, openIndex)
  if (closeIndex === -1) return { unsupported: true, reason: 'script(...) 缺少结束括号' }

  const trigger = source.slice(0, actionMatch.index).trim()
  const tail = source.slice(closeIndex + 1).trim()
  if (tail && !/^with\b/i.test(tail)) {
    return { unsupported: true, reason: 'script(...) 后存在无法识别的内容' }
  }
  if (/^with\s*$/i.test(tail)) return { unsupported: true, reason: 'with 后缺少选项' }

  const actionParts = splitLoonV2TopLevel(source.slice(openIndex + 1, closeIndex))
  if (actionParts.length > 2 || !actionParts[0]) {
    return { unsupported: true, reason: 'script(...) 只支持固定脚本路径和一个可选参数' }
  }

  const jsurlResult = readLoonV2FixedString(actionParts[0], '脚本路径')
  if (jsurlResult.reason || !jsurlResult.value.trim()) {
    return { unsupported: true, reason: jsurlResult.reason || '脚本路径必须是非空固定字符串' }
  }
  const jsurl = jsurlResult.value

  const jsarg = actionParts.length === 2 ? normalizeLoonV2Argument(actionParts[1], targetApp) : ''
  if (jsarg == null) {
    return { unsupported: true, reason: '暂只支持字符串参数或插件对象参数 {${name}, ...}' }
  }

  const optionsText = tail ? tail.replace(/^with\s+/i, '').trim() : ''
  const parsedOptions = parseLoonV2Options(optionsText)
  if (parsedOptions.reason) return { unsupported: true, reason: parsedOptions.reason }

  const warnings = []
  const legacyOptions = []
  let hasBinaryBodyMode = false
  let hasRequiresBody = false
  for (const option of parsedOptions.options) {
    const { key, value } = option
    if (key === 'tag') {
      const tag = readLoonV2FixedString(value, 'tag')
      if (tag.reason) return { unsupported: true, reason: tag.reason }
      legacyOptions.push(`tag=${tag.value}`)
    } else if (key === 'img_url') {
      const imgUrl = readLoonV2FixedString(value, 'img_url', targetApp !== 'loon-plugin')
      if (imgUrl.reason) return { unsupported: true, reason: imgUrl.reason }
      if (targetApp === 'loon-plugin') {
        legacyOptions.push(`img-url=${imgUrl.value}`)
      } else if (targetApp === 'stash-stoverride' && type === 'generic') {
        if (/[&]/.test(imgUrl.value)) {
          return { unsupported: true, reason: 'img_url 用作 Stash Tile icon 时不能包含未编码的 &' }
        }
        legacyOptions.push(`icon=${imgUrl.value}`)
        warnings.push('img_url 已映射为 Stash Tile 的 icon')
      } else {
        warnings.push(`img_url 在 ${targetApp} 输出中没有对应字段，已忽略`)
      }
    } else if (key === 'timeout') {
      const timeout = normalizeLoonV2Timeout(value, targetApp)
      if (timeout == null) return { unsupported: true, reason: 'timeout 必须是正数或动态数字参数' }
      legacyOptions.push(`timeout=${timeout}`)
    } else if (key === 'enable') {
      const enable = normalizeLoonV2Boolean(value, targetApp)
      if (enable == null) return { unsupported: true, reason: 'enable 必须是 Boolean 或动态 Boolean 参数' }
      legacyOptions.push(`enable=${enable}`)
      if (targetApp === 'stash-stoverride' && !/^(true|false)$/i.test(enable)) {
        warnings.push('Stash 不支持动态 enable，已将对应脚本转换为注释')
      } else if (targetApp === 'stash-stoverride' && enable === 'false') {
        warnings.push('Stash 不支持 enable=false，已将对应脚本转换为注释')
      }
    } else if (key === 'debug') {
      const debug = normalizeLoonV2Boolean(value, targetApp)
      if (debug == null) return { unsupported: true, reason: 'debug 必须是 Boolean 或动态 Boolean 参数' }
      warnings.push(`debug 在 ${targetApp} 输出中没有等价字段，已忽略`)
    } else if (key === 'requires_body' || key === 'binary_body_mode') {
      if (type !== 'request' && type !== 'response') {
        return { unsupported: true, reason: `${key} 只适用于 Request/Response Script` }
      }
      if (/^\$\{[^{}]+\}$/.test(value)) {
        return { unsupported: true, reason: `${key} 必须是固定 Boolean，不能引用动态参数` }
      }
      const flag = normalizeLoonV2Boolean(value, targetApp)
      if (flag == null) return { unsupported: true, reason: `${key} 必须是 Boolean` }
      legacyOptions.push(`${key === 'requires_body' ? 'requires-body' : 'binary-body-mode'}=${flag}`)
      if (key === 'requires_body') hasRequiresBody = true
      if (key === 'binary_body_mode') hasBinaryBodyMode = flag === 'true'
    } else {
      return { unsupported: true, reason: `暂不支持 with 字段：${key}` }
    }
  }

  // Loon v2 明确区分 binary_body_mode 与 requires_body，转换时不能凭二进制模式猜测脚本是否需要完整响应体。
  if (hasBinaryBodyMode && !hasRequiresBody && (type === 'request' || type === 'response')) {
    warnings.push('binary_body_mode=true 不会自动开启 requires_body；脚本若读取完整 body，请显式设置 requires_body=true')
  }

  let legacyTrigger
  if (type === 'request' || type === 'response') {
    const triggerMatch = trigger.match(new RegExp(`^${type}\\s+if\\s+([\\s\\S]+)$`, 'i'))
    if (!triggerMatch) return { unsupported: true, reason: `${type} 缺少 if 条件` }
    const condition = parseLoonV2UrlCondition(triggerMatch[1])
    if (condition.reason) return { unsupported: true, reason: condition.reason }
    legacyTrigger = `${type === 'request' ? 'http-request' : 'http-response'} ${condition.pattern}`
  } else if (type === 'cron') {
    const cronMatch = trigger.match(/^cron\s+([\s\S]+)$/i)
    if (!cronMatch) return { unsupported: true, reason: 'cron 缺少 Cron 表达式' }
    const cronValue = cronMatch[1].trim()
    const cronTemplate = normalizeLoonV2Template(cronValue, targetApp)
    if (cronTemplate) {
      legacyTrigger = `cron ${cronTemplate}`
    } else {
      const cronExpression = unwrapLoonV2String(cronValue)
      if (cronExpression == null || !cronExpression.trim()) {
        return { unsupported: true, reason: 'Cron 表达式必须是固定字符串或动态参数' }
      }
      legacyTrigger = `cron ${JSON.stringify(cronExpression)}`
    }
  } else if (/^network-changed$/i.test(trigger)) {
    if (targetApp === 'surge-module' || targetApp === 'shadowrocket-module') {
      legacyTrigger = 'event event-name=network-changed'
    } else {
      legacyTrigger = 'network-changed'
      if (targetApp === 'stash-stoverride') {
        warnings.push('network-changed 在 Stash 中没有等价触发器，已保留为诊断项')
      }
    }
  } else if (/^generic$/i.test(trigger)) {
    legacyTrigger = 'generic'
  } else {
    return { unsupported: true, reason: '无法识别的 Loon v2 触发器' }
  }

  const options = legacyOptions.length > 0 ? `, ${legacyOptions.join(', ')}` : ''
  const argument = jsarg ? `, argument=${jsarg}` : ''
  return {
    line: `${legacyTrigger} script-path=${jsurl}${options}${argument}`,
    objectArgument: actionParts[1]?.trim().startsWith('{') || false,
    warnings,
  }
}

function splitLoonV2ActionList(str) {
  const result = []
  let current = ''
  let quote = ''
  let regex = false
  let regexClass = false
  let escaped = false
  let braceDepth = 0
  let bracketDepth = 0
  let parenDepth = 0

  for (let i = 0; i < str.length; i++) {
    const char = str[i]
    if (quote) {
      current += char
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (regex) {
      current += char
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === '[') {
        regexClass = true
      } else if (char === ']') {
        regexClass = false
      } else if (char === '/' && !regexClass) {
        regex = false
      }
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      current += char
      continue
    }
    if (char === '/' && /(?:\(|,|\[)\s*$/.test(str.slice(0, i))) {
      regex = true
      current += char
      continue
    }
    if (char === '{') braceDepth++
    if (char === '}') braceDepth = Math.max(0, braceDepth - 1)
    if (char === '[') bracketDepth++
    if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    if (char === '(') parenDepth++
    if (char === ')') parenDepth = Math.max(0, parenDepth - 1)
    if (char === '|' && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  result.push(current.trim())
  return result
}

function stripLoonV2InlineComment(source) {
  let quote = ''
  let regex = false
  let regexClass = false
  let escaped = false
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quote) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (regex) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === '[') {
        regexClass = true
      } else if (char === ']') {
        regexClass = false
      } else if (char === '/' && !regexClass) {
        regex = false
      }
      continue
    }
    if (char === '"' || char === "'" || char === String.fromCharCode(96)) {
      quote = char
      continue
    }
    if (char === '/' && /(?:~=|==|!=|,)\s*$/.test(source.slice(0, i))) {
      regex = true
      continue
    }
    const precededBySpace = i === 0 || /\s/.test(source[i - 1])
    if (precededBySpace && (char === '#' || char === ';' || (char === '/' && source[i + 1] === '/'))) {
      return source.slice(0, i).trimEnd()
    }
  }
  return source
}

function findLoonV2ActionClosingParen(str, openIndex) {
  let quote = ''
  let regex = false
  let regexClass = false
  let escaped = false
  let depth = 0
  for (let i = openIndex; i < str.length; i++) {
    const char = str[i]
    if (quote) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === quote) {
        quote = ''
      }
      continue
    }
    if (regex) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === '[') {
        regexClass = true
      } else if (char === ']') {
        regexClass = false
      } else if (char === '/' && !regexClass) {
        regex = false
      }
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char
      continue
    }
    if (char === '/' && /(?:\(|,|\[)\s*$/.test(str.slice(0, i))) {
      regex = true
      continue
    }
    if (char === '(') depth++
    if (char === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function parseLoonV2ActionCall(action) {
  const match = action.match(/^([A-Za-z][A-Za-z0-9_.]*)\s*\(/)
  if (!match) return { reason: 'Action 必须是函数调用' }
  const openIndex = action.indexOf('(', match[0].length - 1)
  const closeIndex = findLoonV2ActionClosingParen(action, openIndex)
  if (closeIndex === -1) return { reason: 'Action 缺少结束括号' }
  if (action.slice(closeIndex + 1).trim()) return { reason: 'Action 后存在无法识别的内容' }
  return {
    name: match[1].toLowerCase(),
    args: splitLoonV2TopLevel(action.slice(openIndex + 1, closeIndex)),
  }
}

function parseLoonV2Literal(value, field) {
  const raw = `${value ?? ''}`.trim()
  const stringValue = unwrapLoonV2String(raw)
  if (stringValue != null) return { value: stringValue }
  try {
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed === 'boolean' || typeof parsed === 'number') {
      return { value: parsed }
    }
  } catch (e) {
    // 继续返回统一的诊断信息。
  }
  return { reason: `${field} 必须是固定字符串、数字、Boolean 或 null` }
}

function parseLoonV2LiteralList(value, field) {
  const raw = `${value ?? ''}`.trim()
  if (!raw.startsWith('[') || !raw.endsWith(']')) {
    const item = parseLoonV2Literal(raw, field)
    return item.reason ? item : { values: [item.value], isArray: false }
  }
  const inner = raw.slice(1, -1).trim()
  if (!inner) return { values: [], isArray: true }
  const values = []
  for (const item of splitLoonV2TopLevel(inner)) {
    const parsed = parseLoonV2Literal(item, field)
    if (parsed.reason) return parsed
    values.push(parsed.value)
  }
  return { values, isArray: true }
}

function parseLoonV2RegexLiteral(value, field) {
  const raw = `${value ?? ''}`.trim()
  if (!raw.startsWith('/')) return { reason: `${field} 必须是正则字面量` }

  let escaped = false
  let regexClass = false
  let closing = -1
  for (let i = 1; i < raw.length; i++) {
    const char = raw[i]
    if (char === '/' && !escaped && !regexClass) {
      closing = i
      break
    }
    if (escaped) escaped = false
    else if (char === '\\') escaped = true
    else if (char === '[') regexClass = true
    else if (char === ']') regexClass = false
  }
  if (closing === -1) return { reason: `${field} 正则缺少结束分隔符 /` }

  const pattern = raw.slice(1, closing)
  const flags = raw.slice(closing + 1).trim()
  if (/[^ims]/.test(flags) || new Set(flags).size !== flags.length) {
    return { reason: `${field} 仅支持 Loon v2 的 i、m、s 正则标记` }
  }
  if (/\r|\n/.test(pattern)) return { reason: `${field} 正则不能跨行` }
  return { value: flags ? `(?${flags})${pattern}` : pattern }
}

function parseLoonV2RegexList(value, field) {
  const raw = `${value ?? ''}`.trim()
  if (!raw.startsWith('[') || !raw.endsWith(']')) {
    const parsed = parseLoonV2RegexLiteral(raw, field)
    return parsed.reason ? parsed : { values: [parsed.value], isArray: false }
  }
  const inner = raw.slice(1, -1).trim()
  if (!inner) return { values: [], isArray: true }
  const values = []
  for (const item of splitLoonV2TopLevel(inner)) {
    const parsed = parseLoonV2RegexLiteral(item, field)
    if (parsed.reason) return parsed
    values.push(parsed.value)
  }
  return { values, isArray: true }
}

function parseLoonV2StringList(value, field) {
  const parsed = parseLoonV2LiteralList(value, field)
  if (parsed.reason) return parsed
  if (parsed.values.some(item => typeof item !== 'string')) {
    return { reason: `${field} 必须是字符串` }
  }
  return parsed
}

function validateLoonV2PairedLists(first, second, label) {
  if (first.isArray !== second.isArray) {
    return { reason: `${label} 不能混用单值和数组` }
  }
  if (first.values.length === 0 || first.values.length !== second.values.length) {
    return { reason: `${label} 的批量参数不能为空或长度不一致` }
  }
  return {}
}

function loonV2MockContentTypeHeader(contentType) {
  const headers = {
    json: 'Content-Type:application/json',
    text: 'Content-Type:text/plain',
    css: 'Content-Type:text/css',
    html: 'Content-Type:text/html',
    javascript: 'Content-Type:text/javascript',
    plain: 'Content-Type:text/plain',
    png: 'Content-Type:image/png',
    gif: 'Content-Type:image/gif',
    jpeg: 'Content-Type:image/jpeg',
    tiff: 'Content-Type:image/tiff',
    svg: 'Content-Type:image/svg+xml',
    mp4: 'Content-Type:video/mp4',
    'form-data': 'Content-Type:application/x-www-form-urlencoded',
  }
  return headers[contentType] || ''
}

function parseLoonV2BodyMockAction(name, phase, args) {
  const contentType = parseLoonV2Literal(args[0], `${name} 内容类型`)
  const source = parseLoonV2Literal(args[1], `${name} Body 或资源路径`)
  const supportedTypes = new Set([
    'json',
    'text',
    'css',
    'html',
    'javascript',
    'plain',
    'png',
    'gif',
    'jpeg',
    'tiff',
    'svg',
    'mp4',
    'form-data',
  ])
  const isFile = name.endsWith('_file')
  if (contentType.reason || source.reason) return { reason: contentType.reason || source.reason }
  if (typeof contentType.value !== 'string' || !supportedTypes.has(contentType.value)) {
    return { reason: `${name} 内容类型不受支持` }
  }
  if (typeof source.value !== 'string' || (isFile && !source.value)) {
    return { reason: `${name} ${isFile ? '资源路径' : 'Body'}必须是${isFile ? '非空' : ''}字符串` }
  }

  let status = 200
  let base64 = false
  if (phase === 'request') {
    if (args.length > 3) return { reason: `${name} 最多接受三个参数` }
    if (args.length === 3) {
      const encoded = parseLoonV2Literal(args[2], `${name} Base64 标记`)
      if (encoded.reason || typeof encoded.value !== 'boolean') {
        return { reason: `${name} 的第三个参数必须是 Boolean` }
      }
      base64 = encoded.value
    }
  } else {
    if (args.length > 4 || args.length < 2) return { reason: `${name} 参数数量无效` }
    if (args.length >= 3) {
      const parsedStatus = parseLoonV2Status(args[2], name)
      if (parsedStatus.reason) return parsedStatus
      status = parsedStatus.value
    }
    if (args.length === 4) {
      const encoded = parseLoonV2Literal(args[3], `${name} Base64 标记`)
      if (encoded.reason || typeof encoded.value !== 'boolean') {
        return { reason: `${name} 的第四个参数必须是 Boolean` }
      }
      base64 = encoded.value
    }
  }
  return { contentType: contentType.value, source: source.value, isFile, status, base64 }
}

function parseLoonV2JsonPaths(value) {
  const parsed = parseLoonV2LiteralList(value, 'JSON 路径')
  if (parsed.reason) return parsed
  if (parsed.values.length === 0 || parsed.values.some(item => typeof item !== 'string' || !item.trim())) {
    return { reason: 'JSON 路径不能为空，且必须是字符串' }
  }
  const paths = parsed.values.map(item => parseJsonPath(item))
  if (paths.some(path => path.length === 0)) return { reason: 'JSON 路径格式无效' }
  return { paths }
}

function parseLoonV2JsonValues(value) {
  const raw = `${value ?? ''}`.trim()
  if (!raw.startsWith('[') || !raw.endsWith(']')) {
    const parsed = parseLoonV2Literal(raw, 'JSON 值')
    return parsed.reason ? parsed : { values: [parsed.value] }
  }
  const inner = raw.slice(1, -1).trim()
  if (!inner) return { values: [] }
  const values = []
  for (const item of splitLoonV2TopLevel(inner)) {
    const parsed = parseLoonV2Literal(item, 'JSON 值')
    if (parsed.reason) return parsed
    values.push(parsed.value)
  }
  return { values }
}

function quoteSurgeField(value) {
  return `"${`${value ?? ''}`
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}"`
}

function decodeSurgeQuotedField(value) {
  // Surge fields can contain literal controls that JSON strings must escape.
  return JSON.parse(value.replace(/[\x00-\x1f]/g, char => JSON.stringify(char).slice(1, -1)))
}

function quoteSurgeJq(value) {
  const text = `${value ?? ''}`.replace(/\r?\n/g, ' ').trim()
  if (!text.includes("'")) return `'${text}'`
  if (!text.includes('"')) return `"${text}"`
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function pushLoonV2MapLocal(pattern, dataType, data, status, header, mark = '') {
  const fields = [`${mark}${pattern}`, `data-type=${dataType}`]
  if (dataType !== 'tiny-gif') fields.push(`data=${quoteSurgeField(data ?? '')}`)
  fields.push(`status-code=${status}`)
  if (header) fields.push(`header=${quoteSurgeField(header)}`)
  MapLocal.push(fields.join(' '))
}

function parseLoonV2Status(value, actionName) {
  const parsed = parseLoonV2Literal(value, `${actionName} status`)
  if (parsed.reason || !Number.isInteger(parsed.value) || parsed.value < 100 || parsed.value > 599) {
    return { reason: `${actionName} status 必须是 100-599 的整数` }
  }
  if (parsed.value < 200 || parsed.value > 999) {
    return { reason: `Surge Map Local 不支持 ${actionName} status=${parsed.value}` }
  }
  return { value: parsed.value }
}

function loonV2JsonReplaceExpression(path, value) {
  const parent = [...path]
  const last = parent.pop()
  const lastJq = typeof last === 'number' ? `${last}` : JSON.stringify(last)
  return `if ((getpath(${JSON.stringify(parent)}) // {}) | has(${lastJq})) then (setpath(${JSON.stringify(path)}; ${JSON.stringify(value)})) else . end`
}

async function loadLoonV2JqFile(url) {
  if (!/^https?:\/\//i.test(url)) return { reason: 'Surge 转换暂不支持本地 jq_file 路径' }
  try {
    const response = await http(url, reqHeaders)
    const status = Number(response?.status ?? response?.statusCode ?? 0)
    const text = `${response?.body ?? ''}`
      .replace(/^\s*#.*$/gm, '')
      .replace(/\r?\n/g, ' ')
      .trim()
    if ((status && status !== 200) || !text) return { reason: `jq_file 下载失败：HTTP ${status || '未知状态'}` }
    return { value: text }
  } catch (e) {
    return { reason: `jq_file 下载失败：${e?.message || e}` }
  }
}

function pushLoonV2JsonRewrite(phase, pattern, operation, paths, values, mark = '') {
  const type = `http-${phase}-jq`
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i]
    let expression
    if (operation === 'delete') {
      expression = `delpaths([${JSON.stringify(path)}])`
    } else if (operation === 'add') {
      expression = `setpath(${JSON.stringify(path)}; ${JSON.stringify(values[i])})`
    } else {
      expression = loonV2JsonReplaceExpression(path, values[i])
    }
    rwbodyBox.push({ type, regex: pattern, value: quoteSurgeJq(expression), mark })
  }
}

function pushLoonV2HeaderRewrite(phase, pattern, action, args, mark = '') {
  const prefix = `http-${phase} ${pattern}`
  const addLine = (type, values) => {
    rwhdBox.push({ mark, noteK: '', x: `${prefix} ${type} ${values.join(' ')}` })
  }
  const name = action.split('.').pop()
  if (name === 'del') {
    const fields = parseLoonV2LiteralList(args[0], 'Header 名称')
    if (fields.reason || fields.values.some(item => typeof item !== 'string')) return fields
    fields.values.forEach(field => addLine('header-del', [quoteSurgeField(field)]))
    return {}
  }

  if (name === 'replace' || name === 'replace_regex') {
    if (args.length !== 3) return { reason: `header.${name} 需要名称、正则和替换值` }
    const fields = parseLoonV2LiteralList(args[0], 'Header 名称')
    const regexes = parseLoonV2RegexList(args[1], 'Header 正则')
    const replacements = parseLoonV2StringList(args[2], 'Header 替换值')
    if (fields.reason || regexes.reason || replacements.reason) return { reason: fields.reason || regexes.reason || replacements.reason }
    const paired = validateLoonV2PairedLists(fields, regexes, `header.${name}`)
    if (paired.reason) return paired
    const pairedReplacements = validateLoonV2PairedLists(fields, replacements, `header.${name}`)
    if (pairedReplacements.reason) return pairedReplacements
    if (fields.values.some(item => typeof item !== 'string')) {
      return { reason: `header.${name} 的名称必须是字符串` }
    }
    fields.values.forEach((field, i) =>
      addLine('header-replace-regex', [quoteSurgeField(field), quoteSurgeField(regexes.values[i]), quoteSurgeField(replacements.values[i])])
    )
    return {}
  }

  if (args.length !== 2) return { reason: `header.${name} 需要名称和值` }
  const fields = parseLoonV2LiteralList(args[0], 'Header 名称')
  const values = parseLoonV2LiteralList(args[1], 'Header 值')
  if (fields.reason || values.reason) return { reason: fields.reason || values.reason }
  if (fields.values.length !== values.values.length || fields.values.some(item => typeof item !== 'string')) {
    return { reason: `header.${name} 的批量参数长度不一致或名称不是字符串` }
  }
  fields.values.forEach((field, i) => {
    const value = quoteSurgeField(values.values[i])
    if (name === 'set') {
      addLine('header-del', [quoteSurgeField(field)])
      addLine('header-add', [quoteSurgeField(field), value])
    } else {
      addLine(`header-${name}`, [quoteSurgeField(field), value])
    }
  })
  return {}
}

async function normalizeLoonV2RewriteLine(line, targetApp, sourceNum, markOverride) {
  if (targetApp === 'loon-plugin') return normalizeLoonV2RewriteToSurge(line, targetApp, sourceNum, markOverride)
  if (!['surge-module', 'shadowrocket-module', 'stash-stoverride'].includes(targetApp)) {
    return normalizeLoonV2RewriteToSurge(line, targetApp, sourceNum, markOverride)
  }
  // Commit all intermediate rules together; a failed later Action must not leave an active prefix.
  const boxes = [MapLocal, rwBox, rwbodyBox, rwhdBox, jsBox]
  const lengths = boxes.map(box => box.length)
  let result
  try {
    result = await normalizeLoonV2RewriteToSurge(line, 'surge-module', sourceNum, markOverride)
    if (result?.handled && targetApp !== 'surge-module' && targetApp !== 'shadowrocket-module') {
      for (const rule of rwbodyBox.slice(lengths[2])) {
        if (rule.type.endsWith('-jq')) {
          rule.stashValue = rule.value.startsWith('"') ? decodeSurgeQuotedField(rule.value) : rule.value.slice(1, -1)
          continue
        }
        const fields = splitLegacyLoonV2Fields(rule.value).map(decodeSurgeQuotedField)
        if (fields?.length !== 2 || fields.some(value => !value || /\s/.test(value))) {
          result = { unsupported: true, reason: 'Stash 正则 Body Rewrite 无法可靠表示空参数或包含空白的参数' }
          return result
        }
        rule.stashValue = fields.join(' ')
      }
      const mark = markOverride === undefined ? getMark(sourceNum, body) : markOverride
      for (const map of MapLocal.splice(lengths[0])) {
        const reason = getMockInfo(map.slice(mark.length), mark, sourceNum, true)
        if (reason) {
          result = { unsupported: true, reason }
          break
        }
      }
    }
    return result
  } catch (error) {
    result = null
    throw error
  } finally {
    if (!result?.handled) boxes.forEach((box, i) => { box.length = lengths[i] })
  }
}

async function normalizeLoonV2RewriteToSurge(line, targetApp, sourceNum, markOverride) {
  const source = `${line ?? ''}`.trim()
  if (!source || /^(#|;|\/\/)/.test(source)) return null
  const match = source.match(/^(request|response)\s+if\s+([\s\S]+?)\s+then\s+([\s\S]+)$/i)
  if (!match) return null
  if (targetApp === 'loon-plugin') return { native: true }
  if (!['surge-module', 'shadowrocket-module'].includes(targetApp)) {
    return { unsupported: true, reason: `当前目标不支持 Loon v2 Rewrite：${targetApp || '未知目标'}` }
  }

  const condition = parseLoonV2UrlCondition(match[2])
  if (condition.reason) return { unsupported: true, reason: condition.reason }
  const pattern = normalizeTargetUrlPattern(condition.pattern, targetApp)
  const phase = match[1].toLowerCase()
  const mark = markOverride === undefined ? getMark(sourceNum, body) : markOverride
  const actions = splitLoonV2ActionList(match[3])
  if (actions.some(action => !action)) return { unsupported: true, reason: 'then 后存在空 Action' }
  const parsedActions = []
  for (const action of actions) {
    const parsed = parseLoonV2ActionCall(action)
    if (parsed.reason) return { unsupported: true, reason: parsed.reason }
    parsedActions.push(parsed)
  }
  // 混合 legacy script 与原生 Action 时交还旧解析器，避免先写入一半转换结果。
  if (parsedActions.some(action => action.name === 'script')) return null

  const mockActions = parsedActions.filter(action => new RegExp(`^${phase}\\.body\\.mock(?:_file)?$`).test(action.name))
  if (mockActions.length > 0) {
    if (phase === 'response') {
      if (mockActions.length !== 1) {
        return { unsupported: true, reason: 'response.body.mock 与 mock_file 只能在一条 Rewrite 中使用一次' }
      }
      const invalidResponseAction = parsedActions.find(
        action =>
          !/^response\.header\.(?:add|set|del|replace|replace_regex)$/.test(action.name) &&
          !/^response\.body\.mock(?:_file)?$/.test(action.name)
      )
      if (invalidResponseAction) {
        return {
          unsupported: true,
          reason: 'response.body.mock 除 response.header.* 外不能与其他 Action 组合',
        }
      }
    } else if (mockActions.length !== 1) {
      return { unsupported: true, reason: 'request.body.mock 与 mock_file 只能在一条 Rewrite 中使用一次' }
    }
  }
  const warnings = []

  for (const parsed of parsedActions) {
    const { name, args } = parsed

    if (/^reject(?:_(?:img|dict|array|video))?$/.test(name)) {
      if (phase !== 'request') return { unsupported: true, reason: `${name} 作用于 response 时不能用 Surge Map Local 等价表达` }
      const statusArg = args[0]
      const status = parseLoonV2Status(statusArg, name)
      if (status.reason) return { unsupported: true, reason: status.reason }
      if (name === 'reject_dict' || name === 'reject_array') {
        if (args.length !== 1) return { unsupported: true, reason: `${name} 只接受 status 参数` }
        pushLoonV2MapLocal(
          pattern,
          'text',
          name === 'reject_dict' ? '{}' : '[]',
          status.value,
          'Content-Type:application/json',
          mark
        )
      } else if (name === 'reject_img') {
        if (args.length !== 1) return { unsupported: true, reason: 'reject_img 只接受 status 参数' }
        pushLoonV2MapLocal(pattern, 'tiny-gif', '', status.value, '', mark)
      } else if (name === 'reject_video') {
        if (args.length !== 1) return { unsupported: true, reason: 'reject_video 只接受 status 参数' }
        pushLoonV2MapLocal(pattern, 'text', '', status.value, 'Content-Type:video/mp4', mark)
        warnings.push('reject_video 已降级为空文本响应；Surge Map Local 没有空视频类型')
      } else {
        if (args.length > 2) return { unsupported: true, reason: 'reject 只接受 status 和可选 body' }
        let data = ''
        if (args.length === 2) {
          const bodyValue = parseLoonV2Literal(args[1], 'reject body')
          if (bodyValue.reason) return { unsupported: true, reason: bodyValue.reason }
          data = bodyValue.value
        }
        pushLoonV2MapLocal(pattern, 'text', data, status.value, '', mark)
      }
      continue
    }

    const jsonMatch = name.match(/^(request|response)\.json\.(add|delete|replace|jq|jq_file)$/)
    if (jsonMatch) {
      if (jsonMatch[1] !== phase) return { unsupported: true, reason: `${name} 与 ${phase} 阶段不匹配` }
      const operation = jsonMatch[2]
      if (operation === 'jq' || operation === 'jq_file') {
        if (args.length !== 1) return { unsupported: true, reason: `${name} 只接受一个参数` }
        const parsedValue = parseLoonV2Literal(args[0], `${name} 参数`)
        if (parsedValue.reason || typeof parsedValue.value !== 'string') {
          return { unsupported: true, reason: parsedValue.reason || `${name} 参数必须是字符串` }
        }
        let expression = parsedValue.value
        if (operation === 'jq_file') {
          const file = await loadLoonV2JqFile(expression)
          if (file.reason) return { unsupported: true, reason: file.reason }
          expression = file.value
        }
        rwbodyBox.push({ type: `http-${phase}-jq`, regex: pattern, value: quoteSurgeJq(expression), mark })
        continue
      }

      const paths = parseLoonV2JsonPaths(args[0])
      if (paths.reason) return { unsupported: true, reason: paths.reason }
      if (operation === 'delete') {
        if (args.length !== 1) return { unsupported: true, reason: 'json.delete 只接受路径参数' }
        pushLoonV2JsonRewrite(phase, pattern, operation, paths.paths, [], mark)
      } else {
        if (args.length !== 2) return { unsupported: true, reason: `json.${operation} 需要路径和值` }
        const values = parseLoonV2JsonValues(args[1])
        if (values.reason) return { unsupported: true, reason: values.reason }
        if (paths.paths.length !== values.values.length) {
          return { unsupported: true, reason: `json.${operation} 的路径和值数量不一致` }
        }
        pushLoonV2JsonRewrite(phase, pattern, operation, paths.paths, values.values, mark)
      }
      continue
    }

    const bodyMatch = name.match(/^(request|response)\.body\.(replace|mock|mock_file)$/)
    if (bodyMatch) {
      if (bodyMatch[1] !== phase) return { unsupported: true, reason: `${name} 与 ${phase} 阶段不匹配` }
      if (bodyMatch[2] === 'replace') {
        if (args.length !== 2) return { unsupported: true, reason: `${name} 需要正则和替换值两个参数` }
        const regexes = parseLoonV2RegexList(args[0], `${name} 正则`)
        const replacements = parseLoonV2StringList(args[1], `${name} 替换值`)
        if (regexes.reason || replacements.reason) {
          return { unsupported: true, reason: regexes.reason || replacements.reason }
        }
        const paired = validateLoonV2PairedLists(regexes, replacements, name)
        if (paired.reason) return { unsupported: true, reason: paired.reason }
        for (let i = 0; i < regexes.values.length; i++) {
          rwbodyBox.push({
            type: `http-${phase}`,
            regex: pattern,
            value: `${quoteSurgeField(regexes.values[i])} ${quoteSurgeField(replacements.values[i])}`,
            mark,
          })
        }
        continue
      }

      const mock = parseLoonV2BodyMockAction(name, phase, args)
      if (mock.reason) return { unsupported: true, reason: mock.reason }
      if (phase === 'response') {
        if (mock.isFile && mock.base64) {
          return { unsupported: true, reason: `${name} 的远程/资源文件 Base64 模式无法由 Surge Map Local 等价表示` }
        }
        const mapType = mock.base64 ? 'base64' : mock.isFile ? 'file' : 'text'
        pushLoonV2MapLocal(
          pattern,
          mapType,
          mock.source,
          mock.status,
          loonV2MockContentTypeHeader(mock.contentType),
          mark
        )
      } else {
        if (mock.isFile) {
          return { unsupported: true, reason: `${name} 的资源文件无法直接转换为 Surge 请求 Body` }
        }
        if (mock.base64) {
          return { unsupported: true, reason: `${name} 的 Base64 请求 Body 没有等价的 Surge Body Rewrite 输出` }
        }
        rwbodyBox.push({
          type: 'http-request',
          regex: pattern,
          value: `${quoteSurgeField('(?s)^.*$')} ${quoteSurgeField(mock.source)}`,
          mark,
        })
        warnings.push(`${name} 已转换为请求 Body 全量替换；目标客户端不保留原始 Content-Type 声明`)
      }
      continue
    }

    const headerMatch = name.match(/^(request|response)\.header\.(set|add|del|replace|replace_regex)$/)
    if (headerMatch) {
      if (headerMatch[1] !== phase) return { unsupported: true, reason: `${name} 与 ${phase} 阶段不匹配` }
      const header = pushLoonV2HeaderRewrite(phase, pattern, name, args, mark)
      if (header.reason) return { unsupported: true, reason: header.reason }
      continue
    }

    if (name === 'redirect' || name === 'url.replace') {
      if (name === 'redirect') {
        if (args.length !== 2) return { unsupported: true, reason: 'redirect 需要 status 和 URL 两个参数' }
        const status = parseLoonV2Literal(args[0], 'redirect status')
        const target = parseLoonV2Literal(args[1], 'redirect URL')
        if (status.reason || target.reason) return { unsupported: true, reason: status.reason || target.reason }
        if (![302, 307].includes(status.value) || typeof target.value !== 'string') {
          return { unsupported: true, reason: 'Surge 只支持 302/307 且 redirect URL 必须是字符串' }
        }
        const replacement = normalizeLoonV2Replacement(target.value, condition.captureAlias, targetApp)
        if (replacement.reason) return { unsupported: true, reason: replacement.reason }
        rwBox.push({ mark, noteK: '', rwptn: pattern, rwvalue: replacement.value, rwtype: `${status.value}` })
      } else {
        if (args.length !== 1) return { unsupported: true, reason: 'url.replace 需要 replacement 参数' }
        const target = parseLoonV2Literal(args[0], 'url.replace replacement')
        if (target.reason || typeof target.value !== 'string') {
          return { unsupported: true, reason: target.reason || 'url.replace replacement 必须是字符串' }
        }
        const replacement = normalizeLoonV2Replacement(target.value, condition.captureAlias, targetApp)
        if (replacement.reason) return { unsupported: true, reason: replacement.reason }
        rwBox.push({ mark, noteK: '', rwptn: pattern, rwvalue: replacement.value, rwtype: 'header' })
      }
      continue
    }

    return { unsupported: true, reason: `暂不支持 Loon v2 Action：${name}` }
  }
  return { handled: true, warnings }
}

function splitTopLevel(str, sep = ',') {
  let arr = []
  let current = ''
  let quote = ''
  let braceDepth = 0
  let bracketDepth = 0
  let parenDepth = 0
  for (let i = 0; i < str.length; i++) {
    const char = str[i]
    const prev = str[i - 1]
    if (quote) {
      current += char
      if (char === quote && prev !== '\\') quote = ''
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      current += char
      continue
    }
    if (char === '{') braceDepth++
    if (char === '}') braceDepth = Math.max(0, braceDepth - 1)
    if (char === '[') bracketDepth++
    if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1)
    if (char === '(') parenDepth++
    if (char === ')') parenDepth = Math.max(0, parenDepth - 1)
    if (char === sep && braceDepth === 0 && bracketDepth === 0 && parenDepth === 0) {
      arr.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  arr.push(current.trim())
  return arr
}

function splitFirstTopLevel(str, sep) {
  const parts = splitTopLevel(str, sep)
  return [parts[0] || '', parts.slice(1).join(sep).trim()]
}

function quoteIfNeeded(str) {
  str = `${str ?? ''}`.trim()
  if (/^'.*'$/.test(str)) str = `"${str.slice(1, -1)}"`
  return /[\s,]/.test(str) && !/^".*"$/.test(str) ? `"${str}"` : str
}

function quoteLoonInputValue(str) {
  str = stripWrapQuote(`${str ?? ''}`.trim())
  return `"${str}"`
}

function getSwitchDefault(value) {
  value = stripWrapQuote(`${value ?? ''}`.trim())
    .split(',')[0]
    .trim()
  return /^true$/i.test(value) ? 'true' : 'false'
}

function getToggleSwitchDefault(value) {
  value = stripWrapQuote(`${value ?? ''}`.trim())
    .split(',')[0]
    .trim()
  return /^(false|0|off|no|#)?$/i.test(value) ? 'false' : 'true'
}

function getSurgeArgumentDefault(item, isRuleToggle = false) {
  const value = `${item.value ?? ''}`.trim()
  if (isRuleToggle) return getSwitchDefault(value) == 'true' ? '' : '#'
  if (item.type == 'switch') return getSwitchDefault(value)
  return quoteIfNeeded(splitTopLevel(value, ',')[0] || value)
}

function formatLoonArgumentValue(item, type = item.type, isRuleToggle = false) {
  const value = `${item.value ?? ''}`.trim()
  if (type == 'switch') {
    const switchDefault = isRuleToggle ? getToggleSwitchDefault(value) : getSwitchDefault(value)
    return switchDefault == 'true' ? 'true,false' : 'false,true'
  }
  return quoteLoonInputValue(value)
}

function isLoonArgumentList(str) {
  return /^\s*\[(?:\s*\{[^{}]+\}\s*,?)+\]\s*$/.test(stripWrapQuote(str))
}

function getLoonObjectArgumentKeys(str) {
  const value = stripWrapQuote(str).trim()
  const matched = value.match(/^\{\s*([^{}]+)\s*\}$/)
  if (!matched) return []

  const keys = splitTopLevel(matched[1], ',').map(item => item.trim())
  const declaredKeys = new Set(sgArg.filter(item => item.noteK !== '#').map(item => item.key))
  if (
    keys.length === 0 ||
    keys.some(key => !key || !declaredKeys.has(key)) ||
    new Set(keys).size !== keys.length
  ) {
    return []
  }
  return keys
}

function quoteStashYamlString(value) {
  return `'${`${value ?? ''}`.replace(/'/g, "''")}'`
}

function formatStashArgumentDefinitions(keys) {
  const definitions = []
  for (const key of keys) {
    const item = sgArg.find(argument => argument.key === key && argument.noteK !== '#')
    if (!item) continue
    const { tag, desc } = parseArgumentTagFields(item.tag)
    const title = tag && tag !== key ? stripWrapQuote(tag) : key
    const description = desc && desc !== key ? stripWrapQuote(desc) : ''
    const type = `${item.type ?? ''}`.toLowerCase()
    const stashType = ['switch', 'select'].includes(type) ? type : 'input'
    const lines = [
      `  ${key}:`,
      `    type: ${stashType}`,
      `    title: ${quoteStashYamlString(title)}`,
    ]
    if (description) lines.push(`    description: ${quoteStashYamlString(description)}`)

    if (type === 'switch') {
      lines.push(`    default: ${getSwitchDefault(item.value)}`)
    } else if (type === 'select') {
      const options = [...new Set(getArgumentOptions(item))]
      const defaultValue = stripWrapQuote(splitTopLevel(`${item.value ?? ''}`, ',')[0] ?? '')
      if (options.length === 0 || !options.includes(defaultValue)) {
        targetCompatibilityWarnings.push(`Stash 下拉参数 ${key} 的默认值不在选项中，未生成该参数声明。`)
        continue
      }
      lines.push(`    default: ${quoteStashYamlString(defaultValue)}`, '    options:')
      for (const option of options) lines.push(`      - value: ${quoteStashYamlString(option)}`)
    } else {
      const defaultValue = stripWrapQuote(splitTopLevel(`${item.value ?? ''}`, ',')[0] ?? '')
      if (defaultValue !== '') lines.push(`    default: ${quoteStashYamlString(defaultValue)}`)
    }
    definitions.push(lines.join('\n'))
  }
  return definitions.length > 0 ? `arguments-version: 1\narguments:\n${definitions.join('\n')}` : ''
}

function isLoonArgumentContainer(str) {
  return /^\s*\[[\s\S]*\]\s*$/.test(stripWrapQuote(str))
}

function unwrapJsonArgument(str, targetApp = 'loon-plugin') {
  let value = normalizeTemplateValue(str, targetApp)
  value = stripWrapQuote(value).trim()
  const unescaped = value.replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\\\/g, '\\').trim()
  if (/^\s*\{[\s\S]*\}\s*$/.test(unescaped) && /:/.test(unescaped)) return unescaped
  if (/^\s*\{[\s\S]*\}\s*$/.test(value) && /:/.test(value)) return value
  return /^\s*\{[\s\S]*\}\s*$/.test(unescaped) && /:/.test(unescaped) ? unescaped : ''
}

function isJsonObjectArgument(str) {
  return !!unwrapJsonArgument(str)
}

function formatLoonJsonArgument(str, renameMap = argumentKeyRenameMap) {
  const objectBody = unwrapJsonArgument(str, 'loon-plugin')
    .replace(/["']([^"']+)["']\s*:/g, '$1:')
    .replace(/:\s*["']?\{\{\{([^{}]+)\}\}\}["']?/g, ':$1')
    .replace(/:\s*["']?\{\{([^{}]+)\}\}["']?/g, ':$1')
    .replace(/:\s*["']?\{([^{}]+)\}["']?/g, ':$1')
    .replace(/^\s*\{|\}\s*$/g, '')
  return splitTopLevel(objectBody, ',')
    .filter(Boolean)
    .map(item => {
      const [key, value] = splitFirstTopLevel(item, ':')
      const scriptKey = stripWrapQuote(key).replace(/^\\+|\\+$/g, '')
      const templateKey = stripWrapQuote(value).replace(/^\{+|\}+$/g, '').replace(/^\\+|\\+$/g, '')
      if (templateKey && scriptKey) renameMap.set(templateKey, scriptKey)
      return `{${scriptKey}}`
    })
    .join(',')
}

function collectArgumentKeyRenameMap(box) {
  for (let i = 0; i < box.length; i++) {
    if (isJsonObjectArgument(box[i].jsarg)) {
      formatLoonJsonArgument(box[i].jsarg)
      continue
    }
    parseSurgeTemplateArgumentPairs(box[i].jsarg)
  }
}

function getTemplateKeys(str) {
  str = stripWrapQuote(str)
  return [
    ...[...str.matchAll(/\{\{\{([^{}]+)\}\}\}/g)].map(item => item[1].trim()),
    ...[...str.replace(/\{\{\{[^{}]+\}\}\}/g, '').matchAll(/\{([^{}]+)\}/g)].map(item => item[1].trim()),
  ].filter(Boolean)
}

function getArgumentDefaultValue(item) {
  const value = `${item?.value ?? ''}`.trim()
  return stripWrapQuote(splitTopLevel(value, ',')[0] || value).trim()
}

function collectArgumentUsage(jsBox, hnBox = [], nativeLines = []) {
  const usage = { all: new Set(), active: new Set(), commented: new Set() }
  const collect = (value, isCommented) => {
    getTemplateKeys(value || '').forEach(key => {
      usage.all.add(key)
      usage[isCommented ? 'commented' : 'active'].add(key)
    })
  }
  for (let i = 0; i < jsBox.length; i++) {
    const isCommented = jsBox[i].noteK == '#'
    ;['jsarg', 'jsenable', 'cronexp'].forEach(field => collect(jsBox[i][field], isCommented))
  }
  for (let i = 0; i < hnBox.length; i++) {
    const key = getHnToggleKey(hnBox[i])
    if (key) usage.all.add(key), usage.active.add(key)
  }
  for (let i = 0; i < nativeLines.length; i++) {
    const line = nativeLines[i].line || ''
    collect(line, /^#/.test(line))
  }
  return usage
}

function filterLoonArguments(args, jsBox, hnBox = [], nativeLines = []) {
  const usage = collectArgumentUsage(jsBox, hnBox, nativeLines)
  return args
    .filter(item => {
      const sourceKey = item.key
      const targetKey = argumentKeyRenameMap.get(sourceKey) || sourceKey
      const defaultValue = getArgumentDefaultValue(item)
      if (!usage.all.has(sourceKey) && !usage.all.has(targetKey)) return false
      if (defaultValue === '--' && sourceKey === targetKey) return false
      return true
    })
    .map(item => {
      const sourceKey = item.key
      const targetKey = argumentKeyRenameMap.get(sourceKey) || sourceKey
      const keys = [sourceKey, targetKey]
      const active = keys.some(key => usage.active.has(key))
      const commented = keys.some(key => usage.commented.has(key))
      // An explicit exclusion on the Argument declaration takes precedence
      // over usage discovered in an active Script. Otherwise x can target
      // only the Argument line and the retained declaration loses its '#'.
      const noteK = item.noteK == '#' ? '#' : active ? '' : commented ? '#' : ''
      return { ...item, noteK }
    })
}

function getLoonArgumentKeys(str) {
  str = stripWrapQuote(str)
  if (!isLoonArgumentList(str)) return []
  return [...str.matchAll(/\{([^{}]+)\}/g)].map(item => item[1].trim()).filter(Boolean)
}

function getSurgeTemplateArgumentKeys(str) {
  str = stripWrapQuote(str)
  if (!/\{\{\{[^{}]+\}\}\}/.test(str)) return []
  return splitTopLevel(str, '&')
    .map(item => {
      const matched = item.match(/^\s*([^=\s]+)\s*=\s*"?\{\{\{([^{}]+)\}\}\}"?\s*$/)
      return matched && matched[1].trim() === matched[2].trim() ? matched[1].trim() : ''
    })
    .filter(Boolean)
}

function parseSurgeTemplateArgumentPairs(str, renameMap = argumentKeyRenameMap) {
  str = stripWrapQuote(str)
  if (!/(\{\{\{[^{}]+\}\}\}|\{[^{}]+\})/.test(str) || !/&/.test(str) && !/^\s*[^=\s]+\s*=/.test(str)) return []
  const items = splitTopLevel(str, '&')
  const pairs = []
  for (let i = 0; i < items.length; i++) {
    const matched = items[i].match(/^\s*([^=\s]+)\s*=\s*["']?(?:\{\{\{([^{}]+)\}\}\}|\{([^{}]+)\})["']?\s*$/)
    if (!matched) return []
    const scriptKey = matched[1].trim()
    const templateKey = (matched[2] || matched[3] || '').trim()
    if (scriptKey && templateKey) renameMap.set(templateKey, scriptKey)
    pairs.push({ scriptKey, templateKey })
  }
  return pairs
}

function getSurgeTemplateArgumentListKeys(str) {
  return parseSurgeTemplateArgumentPairs(str).map(item => item.scriptKey)
}

function normalizeScriptArgument(jsarg, targetApp) {
  if (!jsarg) return jsarg
  const loonObjectKeys = getLoonObjectArgumentKeys(jsarg)
  if ((targetApp == 'surge-module' || targetApp == 'shadowrocket-module') && loonObjectKeys.length > 0) {
    const queryArgument = loonObjectKeys.map(key => `${key}={${key}}`).join('&')
    return JSON.stringify(queryArgument)
  }
  const loonKeys = getLoonArgumentKeys(jsarg)
  if ((targetApp == 'surge-module' || targetApp == 'shadowrocket-module') && loonKeys.length > 0) {
    // 输出阶段会统一将已声明参数提升为 {{{name}}}；这里保留单层模板，
    // 避免后续的通用模板归一化重复套用花括号。
    return loonKeys.map(key => `${key}="{${key}}"`).join('&')
  }
  if (targetApp == 'loon-plugin') {
    if (isJsonObjectArgument(jsarg)) return `[${formatLoonJsonArgument(jsarg)}]`
    const surgeListKeys = getSurgeTemplateArgumentListKeys(jsarg)
    if (surgeListKeys.length > 0) return `[${surgeListKeys.map(key => `{${key}}`).join(',')}]`
    const surgeKeys = getSurgeTemplateArgumentKeys(jsarg)
    if (surgeKeys.length > 0) return `[${surgeKeys.map(key => `{${key}}`).join(',')}]`
  }
  if (targetApp == 'loon-plugin') return normalizeTemplateValue(jsarg, targetApp)
  return jsarg
}

// URL query parameter order is not part of an HTTP endpoint's identity.  A
// number of Loon plugins write `\\?key` as shorthand for "the query starts
// with key", while real clients routinely prepend tracking/auth parameters.
// Surge, Shadowrocket, and Stash match the converted regex directly, so
// preserve the original pattern for Loon and make that shorthand
// order-insensitive only in those outputs. The narrow key-shaped match avoids
// rewriting regex operators or arbitrary escaped question marks.
function normalizeTargetUrlPattern(pattern, target = targetApp) {
  if (!pattern || !['surge-module', 'shadowrocket-module', 'stash-stoverride'].includes(target)) return pattern
  return `${pattern}`.replace(/\\\?([A-Za-z_][A-Za-z0-9_.-]*)(?![A-Za-z0-9_.-])/g, '\\?(?:[^#?&]+&)*$1')
}

function normalizeTargetRewriteLine(line, target = targetApp) {
  if (!line || !['surge-module', 'shadowrocket-module', 'stash-stoverride'].includes(target)) return line
  return `${line}`.replace(
    /^(#?)(http-(?:request|response)\s+)(\S+)/,
    (_, comment, prefix, pattern) => comment + prefix + normalizeTargetUrlPattern(pattern, target)
  )
}

function takeLeadingTemplate(str) {
  const matched = `${str ?? ''}`.match(/^(\s*)\{\{\{([^{}]+)\}\}\}\s*(.*)$/)
  return matched ? { key: matched[2].trim(), rest: matched[1] + matched[3] } : null
}

function getHnValue(item) {
  return typeof item == 'object' && item !== null ? item.value : item
}

function getHnToggleKey(item) {
  return typeof item == 'object' && item !== null ? item.toggleKey : ''
}

function normalizeTemplateValue(value, targetApp) {
  if (!value) return value
  value = stripWrapQuote(value)
  if (targetApp == 'surge-module' || targetApp == 'shadowrocket-module') {
    return wrapStandaloneTemplateValues(value)
  }
  if (targetApp == 'loon-plugin') {
    return value.replace(/\{\{\{([^{}]+)\}\}\}/g, '{$1}')
  }
  return value
}

function formatCronexp(value, targetApp) {
  if (!value) return value
  value = normalizeTemplateValue(value, targetApp)
  if ((targetApp == 'surge-module' || targetApp == 'shadowrocket-module') && /\{\{\{[^{}]+\}\}\}/.test(value)) {
    return `"${value}"`
  }
  return /,/.test(value) ? `"${value}"` : value
}

function formatLoonV2UrlRegexFromLegacy(pattern) {
  let raw = stripWrapQuote(`${pattern ?? ''}`.trim()).replace(/\\x20/g, ' ')
  if (!raw) return null

  const inlineFlags = raw.match(/^\(\?([ims]+)\)([\s\S]*)$/i)
  let flags = 'i'
  if (inlineFlags) {
    flags = inlineFlags[1].toLowerCase()
    raw = inlineFlags[2]
  }

  if (raw.startsWith('/') && raw.lastIndexOf('/') > 0) {
    const closing = raw.lastIndexOf('/')
    const literalFlags = raw.slice(closing + 1).trim()
    if (/^[ims]*$/i.test(literalFlags)) {
      flags = literalFlags || flags
      raw = raw.slice(1, closing)
    }
  }

  let output = ''
  let escaped = false
  for (const char of raw) {
    if (char === '/' && !escaped) output += '\\/'
    else output += char
    if (escaped) escaped = false
    else if (char === '\\') escaped = true
  }
  return `/${output}/${flags}`
}

function formatLoonV2FixedString(value) {
  const raw = stripWrapQuote(`${value ?? ''}`.trim()).replace(/\\x20/g, ' ')
  return /[\r\n]/.test(raw) ? null : JSON.stringify(raw)
}

function formatLoonV2TemplateFromLegacy(value) {
  const raw = `${value ?? ''}`.trim()
  if (/^\$\{[^{}]+\}$/.test(raw)) return raw
  const matched = raw.match(/^\{\{\{([^{}]+)\}\}\}$|^\{([^{}]+)\}$/)
  return matched ? '${' + (matched[1] || matched[2]).trim() + '}' : null
}

function formatLoonV2BooleanFromLegacy(value) {
  const raw = `${value ?? ''}`.trim()
  const template = formatLoonV2TemplateFromLegacy(raw)
  if (template) return template
  if (/^(true|false)$/i.test(raw)) return raw.toLowerCase()
  return null
}

function formatLoonV2TimeoutFromLegacy(value) {
  const raw = `${value ?? ''}`.trim()
  const template = formatLoonV2TemplateFromLegacy(raw)
  if (template) return template
  const scalar = stripWrapQuote(raw)
  if (!/^\+?(?:(?:\d+(?:\.\d*)?)|(?:\.\d+))(?:e[+-]?\d+)?$/i.test(scalar)) return null
  if (!Number.isFinite(Number(scalar)) || Number(scalar) <= 0) return null
  return scalar
}

function formatLoonV2PluginObject(keys) {
  const normalized = keys.map(item => `${item ?? ''}`.trim()).filter(Boolean)
  if (normalized.length === 0 || new Set(normalized).size !== normalized.length) return null
  if (normalized.some(key => !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key))) return null
  return '{' + normalized.map(key => '${' + key + '}').join(', ') + '}'
}

function formatLoonV2ArgumentFromLegacy(value) {
  let raw = `${value ?? ''}`.trim()
  if (!raw) return ''

  try {
    const decoded = decodeURIComponent(raw)
    if (decoded && decoded !== raw && (decoded.startsWith('[') || decoded.startsWith('{'))) raw = decoded
  } catch (e) {}

  const listMatch = raw.match(/^\[([\s\S]*)\]$/)
  if (listMatch) {
    const keys = splitLoonV2TopLevel(listMatch[1])
      .map(item => item.match(/^\s*\{+\s*\$?\{?\s*([^{}]+?)\s*\}?\s*\}+\s*$/)?.[1])
      .filter(Boolean)
    const object = formatLoonV2PluginObject(keys)
    if (object) return object
  }

  if (/^\{[\s\S]*\}$/.test(raw)) {
    const objectKeys = raw
      .slice(1, -1)
      .split(/[,&]/)
      .map(item => item.match(/^\s*(?:[^:=]+\s*:\s*)?\$?\{?([^{}]+)\}?\s*$/)?.[1])
      .filter(Boolean)
    const object = formatLoonV2PluginObject(objectKeys)
    if (object) return object
  }

  const pairs = parseSurgeTemplateArgumentPairs(raw, new Map())
  if (pairs.length > 0) return formatLoonV2PluginObject(pairs.map(item => item.scriptKey))

  const quoted = unwrapLoonV2String(raw)
  return JSON.stringify(quoted == null ? stripWrapQuote(raw) : quoted)
}

function formatLegacyScriptAsLoonV2(fields) {
  let type = `${fields.jstype ?? ''}`.toLowerCase()
  if (type === 'http-request') type = 'request'
  if (type === 'http-response') type = 'response'
  if (type === 'event') {
    if (fields.eventname && fields.eventname !== 'network-changed') {
      return { unsupported: `事件触发器 ${fields.eventname} 没有 Loon v2 等价语法` }
    }
    type = 'network-changed'
  }
  if (!['request', 'response', 'cron', 'network-changed', 'generic'].includes(type)) {
    return { unsupported: `脚本触发器 ${fields.jstype || '未知'} 没有 Loon v2 等价语法` }
  }

  let trigger
  if (type === 'request' || type === 'response') {
    const regex = formatLoonV2UrlRegexFromLegacy(fields.jsptn)
    if (!regex) return { unsupported: `${type} Script 缺少可转换的 URL 条件` }
    trigger = `${type} if \${url} ~= ${regex}`
  } else if (type === 'cron') {
    const cron = formatLoonV2TemplateFromLegacy(fields.cronexp) || stripWrapQuote(`${fields.cronexp ?? ''}`.trim())
    if (!cron) return { unsupported: 'Cron Script 缺少 Cron 表达式' }
    trigger = /^\$\{[^{}]+\}$/.test(cron) ? `cron ${cron}` : `cron ${JSON.stringify(cron)}`
  } else {
    trigger = type
  }

  const scriptPath = formatLoonV2FixedString(fields.jsurl)
  if (!scriptPath) return { unsupported: 'Script 路径为空或包含换行' }
  const argument = formatLoonV2ArgumentFromLegacy(fields.jsarg)
  const action = `script(${scriptPath}${argument ? `, ${argument}` : ''})`
  const options = []

  const tag = formatLoonV2FixedString(fields.jsname)
  if (tag) options.push(`tag=${tag}`)

  const timeoutValue = formatLoonV2TimeoutFromLegacy(fields.timeout)
  if (fields.timeout) {
    if (timeoutValue) options.push(`timeout=${timeoutValue}`)
    else fields.warnings.push('timeout 无法转换为 Loon v2 正数，已使用默认值')
  }

  const enable = formatLoonV2BooleanFromLegacy(fields.jsenable)
  if (fields.jsenable) {
    if (enable) options.push(`enable=${enable}`)
    else fields.warnings.push('enable 无法转换为 Loon v2 Boolean，已省略')
  }

  const imgUrl = fields.img || fields.tilesicon
  if (imgUrl) {
    const img = formatLoonV2FixedString(imgUrl)
    if (img) options.push(`img_url=${img}`)
    else fields.warnings.push('img-url 无法转换为 Loon v2 固定字符串，已省略')
  }

  if (type === 'request' || type === 'response') {
    const requiresBody = formatLoonV2BooleanFromLegacy(fields.rebody)
    const binaryBody = formatLoonV2BooleanFromLegacy(fields.proto)
    if (fields.rebody) {
      if (requiresBody) options.push(`requires_body=${requiresBody}`)
      else fields.warnings.push('requires-body 无法转换为 Loon v2 Boolean，已省略')
    }
    if (fields.proto) {
      if (binaryBody) options.push(`binary_body_mode=${binaryBody}`)
      else fields.warnings.push('binary-body-mode 无法转换为 Loon v2 Boolean，已省略')
    }
  }

  ;[
    ['engine', fields.engine],
    ['max-size', fields.size],
    ['ability', fields.ability],
    ['script-update-interval', fields.updatetime],
    ['wake-system', fields.wakesys],
  ].forEach(([name, value]) => {
    if (value) fields.warnings.push(`${name} 在 Loon v2 Script 中没有等价字段，已省略`)
  })

  const line = `${fields.mark || ''}${fields.noteK || ''}${trigger} then ${action}${
    options.length > 0 ? ` with ${options.join(', ')}` : ''
  }`
  return { line }
}

function splitLegacyLoonV2Fields(value) {
  const fields = []
  let current = ''
  let quote = ''
  let escaped = false
  const backtick = String.fromCharCode(96)
  const source = String(value ?? '').trim()
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quote) {
      current += char
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === quote) quote = ''
      continue
    }
    if (char === '"' || char === "'" || char === backtick) {
      quote = char
      current += char
    } else if (/\s/.test(char)) {
      if (current) {
        fields.push(current)
        current = ''
      }
    } else {
      current += char
    }
  }
  if (current) fields.push(current)
  return fields
}

function splitLegacyLoonV2Prefix(line) {
  let source = String(line ?? '')
  let mark = ''
  while (/^#(?!#)[^\r\n]*\r?\n/.test(source)) {
    const newline = source.indexOf('\n')
    mark += source.slice(0, newline + 1)
    source = source.slice(newline + 1)
  }
  const disabled = /^#/.test(source) && !/^#!/.test(source)
  if (disabled) source = source.slice(1)
  return { source: source.trim(), mark, disabled }
}

function unwrapLegacyLoonV2Value(value) {
  const raw = String(value ?? '').trim().replace(/\\x20/g, ' ')
  const unwrapped = unwrapLoonV2String(raw)
  return stripWrapQuote(unwrapped == null ? raw : unwrapped)
}

function formatLegacyLoonV2StringArgument(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const template = formatLoonV2TemplateFromLegacy(raw)
  if (template) return template
  const text = unwrapLegacyLoonV2Value(raw)
  return /[\r\n]/.test(text) ? null : JSON.stringify(text)
}

function formatLegacyLoonV2RegexArgument(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  if (raw.startsWith('/')) {
    const closing = raw.lastIndexOf('/')
    const flags = closing > 0 ? raw.slice(closing + 1).trim() : ''
    if (closing > 0 && /^[ims]*$/i.test(flags)) return raw
  }
  const text = unwrapLegacyLoonV2Value(raw)
  if (!text || /[\r\n]/.test(text)) return null
  let pattern = ''
  let escaped = false
  for (const char of text) {
    if (char === '/' && !escaped) pattern += '\\/'
    else pattern += char
    if (escaped) escaped = false
    else if (char === '\\') escaped = true
  }
  return '/' + pattern + '/'
}

function formatLegacyLoonV2JsonValue(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const template = formatLoonV2TemplateFromLegacy(raw)
  if (template) return template
  const text = unwrapLegacyLoonV2Value(raw)
  if (/[\r\n]/.test(text)) return null
  try {
    return JSON.stringify(JSON.parse(text))
  } catch (e) {
    return JSON.stringify(text)
  }
}

function formatLegacyLoonV2StringArray(values) {
  const formatted = values.map(formatLegacyLoonV2StringArgument)
  return formatted.some(value => !value) ? null : '[' + formatted.join(', ') + ']'
}

function formatLegacyLoonV2JsonValueArray(values) {
  const formatted = values.map(formatLegacyLoonV2JsonValue)
  return formatted.some(value => !value) ? null : '[' + formatted.join(', ') + ']'
}

function parseLegacyLoonKeyValueFields(values) {
  const fields = {}
  const source = values.join(' ')
  const matcher = /(?:^|\s)([A-Za-z][A-Za-z0-9_-]*)\s*=\s*("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[^\s]+)/g
  let match
  while ((match = matcher.exec(source))) {
    fields[match[1].toLowerCase()] = match[2]
  }
  return fields
}

function formatLegacyLoonV2BodyAction(phase, action, args, condition) {
  const bodyAction = action.match(/^(request|response)-body-(replace-regex|json-jq|jq|json-add|json-del|json-delete|json-replace)$/i)
  if (!bodyAction || bodyAction[1].toLowerCase() !== phase) return null
  const operation = bodyAction[2].toLowerCase()
  const name = phase + (operation === 'replace-regex' ? '.body.replace' : '.json.' + (operation === 'json-del' || operation === 'json-delete' ? 'delete' : operation.replace(/^json-/, '')))

  if (operation === 'replace-regex') {
    if (args.length < 2) return { unsupported: action + ' 缺少正则或替换值' }
    const regex = formatLegacyLoonV2RegexArgument(args[0])
    const replacement = formatLegacyLoonV2StringArgument(args.slice(1).join(' '))
    if (!regex || !replacement) return { unsupported: action + ' 的参数无法转换为 Loon v2' }
    return { line: condition + ' then ' + name + '(' + regex + ', ' + replacement + ')' }
  }

  if (operation === 'jq' || operation === 'json-jq') {
    if (args.length === 0) return { unsupported: action + ' 缺少 jq 表达式' }
    const expression = formatLegacyLoonV2StringArgument(args.join(' '))
    return expression ? { line: condition + ' then ' + name + '(' + expression + ')' } : { unsupported: action + ' 的 jq 表达式无法转换' }
  }

  if (operation === 'json-del' || operation === 'json-delete') {
    if (args.length === 0) return { unsupported: action + ' 缺少 JSON 路径' }
    const paths = args.map(formatLegacyLoonV2StringArgument)
    const pathArg = paths.length === 1 ? paths[0] : formatLegacyLoonV2StringArray(args)
    if (!pathArg || paths.some(value => !value)) return { unsupported: action + ' 的 JSON 路径无法转换' }
    return { line: condition + ' then ' + name + '(' + pathArg + ')' }
  }

  if (args.length < 2 || args.length % 2 !== 0) return { unsupported: action + ' 必须使用成对的路径和值' }
  const paths = []
  const values = []
  for (let i = 0; i < args.length; i += 2) {
    paths.push(args[i])
    values.push(args[i + 1])
  }
  const pathArg = paths.length === 1 ? formatLegacyLoonV2StringArgument(paths[0]) : formatLegacyLoonV2StringArray(paths)
  const valueArg = values.length === 1 ? formatLegacyLoonV2JsonValue(values[0]) : formatLegacyLoonV2JsonValueArray(values)
  if (!pathArg || !valueArg) return { unsupported: action + ' 的 JSON 参数无法转换' }
  return { line: condition + ' then ' + name + '(' + pathArg + ', ' + valueArg + ')' }
}

function formatLegacyLoonV2HeaderActions(phase, action, args, condition) {
  const headerAction = action.match(/^(request|response)-header-(del|add|set|replace|replace-regex)$/i)
  if (!headerAction || headerAction[1].toLowerCase() !== phase) return null
  const operation = headerAction[2].toLowerCase()
  const lines = []
  const addLine = (name, values) => {
    const formatted = values.map(formatLegacyLoonV2StringArgument)
    if (formatted.some(value => !value)) return false
    lines.push(condition + ' then ' + phase + '.header.' + name + '(' + formatted.join(', ') + ')')
    return true
  }

  if (operation === 'del') {
    if (args.length === 0) return { unsupported: action + ' 缺少 Header 名称' }
    for (const item of args) {
      if (!addLine('del', [item])) return { unsupported: action + ' 的 Header 名称无法转换' }
    }
    return { lines }
  }

  if (operation === 'replace-regex') {
    if (args.length < 3 || args.length % 3 !== 0) return { unsupported: action + ' 必须使用名称、正则、替换值三元组' }
    for (let i = 0; i < args.length; i += 3) {
      const name = formatLegacyLoonV2StringArgument(args[i])
      const regex = formatLegacyLoonV2RegexArgument(args[i + 1])
      const replacement = formatLegacyLoonV2StringArgument(args[i + 2])
      if (!name || !regex || !replacement) return { unsupported: action + ' 的参数无法转换为 Loon v2' }
      lines.push(condition + ' then ' + phase + '.header.replace(' + name + ', ' + regex + ', ' + replacement + ')')
    }
    return { lines }
  }

  if (operation === 'replace' && args.length >= 3 && args.length % 3 === 0) {
    for (let i = 0; i < args.length; i += 3) {
      const name = formatLegacyLoonV2StringArgument(args[i])
      const regex = formatLegacyLoonV2RegexArgument(args[i + 1])
      const replacement = formatLegacyLoonV2StringArgument(args[i + 2])
      if (!name || !regex || !replacement) return { unsupported: action + ' 的参数无法转换为 Loon v2' }
      lines.push(condition + ' then ' + phase + '.header.replace(' + name + ', ' + regex + ', ' + replacement + ')')
    }
    return { lines }
  }

  if (args.length < 2 || args.length % 2 !== 0) return { unsupported: action + ' 必须使用名称和值成对参数' }
  for (let i = 0; i < args.length; i += 2) {
    if (!addLine(operation === 'set' || operation === 'replace' ? 'set' : 'add', [args[i], args[i + 1]])) {
      return { unsupported: action + ' 的参数无法转换为 Loon v2' }
    }
  }
  return { lines }
}

function formatLegacyLoonV2MockAction(action, args, condition) {
  const phase = /^mock-request-body$/i.test(action) ? 'request' : /^mock-response-body$/i.test(action) ? 'response' : ''
  if (!phase) return null
  const fields = parseLegacyLoonKeyValueFields(args)
  const dataType = fields['data-type']
  const data = fields.data
  const dataPath = fields['data-path']
  if (!dataType || (!data && !dataPath)) return { unsupported: action + ' 缺少 data-type 或 Body 数据' }
  const typeArg = formatLegacyLoonV2StringArgument(dataType)
  const sourceArg = formatLegacyLoonV2StringArgument(dataPath || data)
  if (!typeArg || !sourceArg) return { unsupported: action + ' 的内容无法转换为 Loon v2' }
  const isFile = !!dataPath
  const argsOut = [typeArg, sourceArg]
  if (phase === 'response') {
    const status = fields['status-code'] ? stripWrapQuote(fields['status-code']) : '200'
    if (!/^[1-5][0-9]{2}$/.test(status)) return { unsupported: action + ' 的 status-code 不是有效 HTTP 状态码' }
    argsOut.push(status)
  }
  if (fields['mock-data-is-base64']) {
    const encoded = formatLoonV2BooleanFromLegacy(fields['mock-data-is-base64'])
    if (!encoded) return { unsupported: action + ' 的 mock-data-is-base64 不是 Boolean' }
    argsOut.push(encoded)
  }
  const method = isFile ? 'mock_file' : 'mock'
  return { line: condition.replace(/^request|^response/, phase) + ' then ' + phase + '.body.' + method + '(' + argsOut.join(', ') + ')' }
}

function formatLegacyLoonV2RewriteLine(line) {
  const prefix = splitLegacyLoonV2Prefix(line)
  const source = prefix.source
  if (!source || /^(request|response)\s+if\s+/i.test(source)) return null
  const fields = splitLegacyLoonV2Fields(source)
  if (fields.length < 2) return null

  const pattern = fields[0]
  let action = fields[1].toLowerCase()
  let args = fields.slice(2)
  const trailingAction = fields[fields.length - 1]?.toLowerCase()
  if (
    fields.length >= 3 &&
    /^(?:reject(?:-(?:dict|array|img|tinygif|video|200))?|302|307|header)$/i.test(trailingAction) &&
    !/^(?:reject(?:-(?:dict|array|img|tinygif|video|200))?|302|307|header)$/i.test(action)
  ) {
    action = trailingAction
    args = fields.slice(1, -1)
  }
  if (action === '-' && args.length > 0 && /^reject(?:-|$)/i.test(args[0])) {
    action = args.shift().toLowerCase()
  }

  const decorate = (value, index) => (index === 0 ? prefix.mark : '') + (prefix.disabled ? '#' : '') + value
  const lines = []
  const regex = formatLoonV2UrlRegexFromLegacy(pattern)
  if (!regex) return { unsupported: 'URL 条件无法转换为 Loon v2 正则' }
  const requestCondition = 'request if ${url} ~= ' + regex
  const responseCondition = 'response if ${url} ~= ' + regex

  if (/^reject(?:-|$)/i.test(action)) {
    const kind = action.replace(/^reject-?/i, '').toLowerCase()
    const actionName = {
      '': 'reject',
      '200': 'reject',
      dict: 'reject_dict',
      array: 'reject_array',
      img: 'reject_img',
      tinygif: 'reject_img',
      video: 'reject_video',
    }[kind]
    if (!actionName) return { unsupported: action + ' 没有对应的 Loon v2 Action' }
    const body = kind === '200' ? ', " "' : ''
    lines.push(requestCondition + ' then ' + actionName + '(200' + body + ')')
  } else if (/^(?:302|307)$/i.test(action) || /^(?:302|307)$/i.test(args[0] || '')) {
    const status = /^(?:302|307)$/i.test(action) ? action : args.shift()
    const target = args.shift()
    const targetArg = formatLegacyLoonV2StringArgument(target)
    if (!targetArg) return { unsupported: action + ' 缺少可转换的重定向 URL' }
    lines.push(requestCondition + ' then redirect(' + status + ', ' + targetArg + ')')
  } else if (action === 'header') {
    const targetArg = formatLegacyLoonV2StringArgument(args[0])
    if (!targetArg) return { unsupported: 'header URL Rewrite 缺少可转换的目标 URL' }
    lines.push(requestCondition + ' then url.replace(' + targetArg + ')')
  } else if (/^mock-(?:request|response)-body$/i.test(action)) {
    const mock = formatLegacyLoonV2MockAction(action, args, requestCondition)
    if (mock?.unsupported) return mock
    if (mock?.line) lines.push(mock.line)
  } else {
    const body = formatLegacyLoonV2BodyAction('request', action, args, requestCondition)
    const responseBody = formatLegacyLoonV2BodyAction('response', action, args, responseCondition)
    const responseHeader = /^response-header-/i.test(action)
    const header = formatLegacyLoonV2HeaderActions(responseHeader ? 'response' : 'request', action, args, responseHeader ? responseCondition : requestCondition)
    const converted = body || responseBody || header
    if (!converted) return null
    if (converted.unsupported) return converted
    if (converted.line) lines.push(converted.line)
    if (converted.lines) lines.push(...converted.lines)
  }

  return { lines: lines.map(decorate) }
}

function upgradeLegacyLoonV2RewriteLines(lines) {
  const output = []
  for (const line of lines) {
    const converted = formatLegacyLoonV2RewriteLine(line)
    if (!converted) {
      output.push(line)
      continue
    }
    if (converted.unsupported) {
      loonV2Warnings.push(line + ' → ' + converted.unsupported + '，已保留旧语法')
      output.push(line)
      continue
    }
    output.push(...converted.lines)
  }
  return output
}

function selectLoonV2EditValue(targets, values, name, line, fallback) {
  if (!targets || !values) return { matched: false, value: fallback }
  for (let i = 0; i < targets.length; i++) {
    const target = `${targets[i] ?? ''}`.trim()
    if (target && (name.includes(target) || line.includes(target))) {
      return { matched: true, value: values[i] ?? '' }
    }
  }
  return { matched: false, value: fallback }
}

function applyLoonV2ScriptEdits(line) {
  const source = `${line ?? ''}`.trim()
  const editRequested =
    njsnametarget ||
    timeoutt ||
    nArgTarget ||
    nCron ||
    enginet
  if (!editRequested) return line

  const actionMatch = /\bthen\s+script\s*\(/i.exec(source)
  if (!actionMatch) return line
  const openIndex = source.indexOf('(', actionMatch.index)
  const closeIndex = findLoonV2ClosingParen(source, openIndex)
  if (closeIndex === -1) return line
  const actionParts = splitLoonV2TopLevel(source.slice(openIndex + 1, closeIndex))
  if (actionParts.length > 2 || !actionParts[0]) return line

  const path = unwrapLoonV2String(actionParts[0])
  if (path == null) return line
  const tail = source.slice(closeIndex + 1).trim()
  if (tail && !/^with\b/i.test(tail)) return line
  const parsed = parseLoonV2Options(tail ? tail.replace(/^with\s+/i, '') : '')
  if (parsed.reason) return line
  const options = parsed.options.map(item => ({ ...item }))
  const currentTag = options.find(item => item.key === 'tag')?.value
  const name = unwrapLoonV2String(currentTag || '') || path.substring(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '')
  const originalArgument = actionParts.length === 2 ? actionParts[1] : ''
  const originalTrigger = source.slice(0, actionMatch.index).trim()
  let updated = false

  const updateOption = (key, value) => {
    const index = options.findIndex(item => item.key === key)
    if (index >= 0) options[index].value = value
    else options.push({ key, value })
    updated = true
  }

  const nameEdit = selectLoonV2EditValue(njsnametarget, njsname, name, source, name)
  if (nameEdit.matched && nameEdit.value !== name) {
    const tag = formatLoonV2FixedString(nameEdit.value)
    if (tag) updateOption('tag', tag)
  }

  const timeoutEdit = selectLoonV2EditValue(timeoutt, timeoutv, name, source, null)
  if (timeoutEdit.matched) {
    const timeoutValue = formatLoonV2TimeoutFromLegacy(timeoutEdit.value)
    if (timeoutValue) updateOption('timeout', timeoutValue)
    else loonV2Warnings.push(`${source} → timeout 修改值不是有效的 Loon v2 正数，已保留原值`)
  }

  const argumentEdit = selectLoonV2EditValue(nArgTarget, nArg, name, source, null)
  let argument = originalArgument
  if (argumentEdit.matched) {
    const nextArgument = formatLoonV2ArgumentFromLegacy(argumentEdit.value)
    argument = nextArgument ? nextArgument : ''
    updated = true
  }

  let trigger = originalTrigger
  const type = source.match(/^(request|response|cron|network-changed|generic)\b/i)?.[1]?.toLowerCase()
  if (type === 'cron') {
    const cronMatch = originalTrigger.match(/^cron\s+([\s\S]+)$/i)
    const cronEdit = selectLoonV2EditValue(nCron, ncronexp, name, source, null)
    if (cronMatch && cronEdit.matched) {
      const nextCron = formatLoonV2TemplateFromLegacy(cronEdit.value) || stripWrapQuote(`${cronEdit.value}`.trim())
      if (nextCron) {
        trigger = /^\$\{[^{}]+\}$/.test(nextCron) ? `cron ${nextCron}` : `cron ${JSON.stringify(nextCron)}`
        updated = true
      }
    }
  }

  if (enginet) {
    const engineEdit = selectLoonV2EditValue(enginet, enginev, name, source, null)
    if (engineEdit.matched) loonV2Warnings.push(`${source} → Loon v2 没有 engine 参数，未应用该修改`)
  }

  if (!updated) return line
  const action = `script(${JSON.stringify(path)}${argument ? `, ${argument}` : ''})`
  return `${trigger} then ${action}${options.length > 0 ? ` with ${options.map(item => `${item.key}=${item.value}`).join(', ')}` : ''}`
}

function getSurgeRuleTogglePrefix(value) {
  if (!value) return ''
  const keys = getTemplateKeys(value)
  if (keys.length > 0) return `{{{${keys[0]}}}}`
  return getSwitchDefault(value) == 'false' ? '#' : ''
}

function parseArgumentTagFields(str) {
  str = `${str ?? ''}`.trim()
  const tag = str.match(/(?:^|,\s*)tag\s*=\s*([\s\S]*?)(?=,\s*desc\s*=|$)/)?.[1]?.trim()
  const desc = str.match(/(?:^|,\s*)desc\s*=\s*([\s\S]*)/)?.[1]?.trim()
  return { tag, desc }
}

function escapeArgumentDesc(str) {
  return `${str ?? ''}`.replace(/\r?\n/g, '\\n').trim()
}

function normalizeArgumentOptions(options) {
  return (Array.isArray(options) ? options : [])
    .map(value => stripWrapQuote(`${value ?? ''}`.trim()))
    .filter(Boolean)
}

function getArgumentOptions(item) {
  const options = normalizeArgumentOptions(item?.options)
  if (options.length > 1) return options
  if (item?.type != 'switch' && item?.type != 'select') return []
  return normalizeArgumentOptions(splitTopLevel(`${item?.value ?? ''}`, ','))
}

function formatArgumentOptionsDesc(item, isRuleToggle = false) {
  if (isRuleToggle) return '可选值: 留空启用, # 禁用'
  const options = getArgumentOptions(item)
  if (options.length <= 1) return ''
  return `可选值: ${options.map(quoteIfNeeded).join(', ')}`
}

function buildSurgeArgumentsDesc(args, ruleToggleArgs = new Map()) {
  return args
    .map(item => {
      const { tag, desc } = parseArgumentTagFields(item.tag)
      const title = tag && tag !== item.key ? tag : item.key
      const detail = desc && desc !== item.key ? desc : ''
      const options = formatArgumentOptionsDesc(item, ruleToggleArgs.has(item.key))
      return `${item.key}: ${escapeArgumentDesc([title, detail, options].filter(Boolean).join('\n'))}`
    })
    .filter(Boolean)
    .join('\\n\\n')
}

function escapeRegExp(str) {
  return `${str}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Avoid RegExp lookbehind here: older iOS JavaScriptCore versions reject it
// with "invalid group specifier name" before the script can run.
function wrapStandaloneTemplateToken(value, key) {
  const token = new RegExp(`(^|[^\\{])\\{${escapeRegExp(key)}\\}(?!\\})`, 'g')
  return value.replace(token, (_, prefix) => `${prefix}{{{${key}}}}`)
}

function wrapStandaloneTemplateValues(value) {
  return value.replace(/(^|[^\{])\{([^{}]+)\}(?!\})/g, (_, prefix, key) => `${prefix}{{{${key}}}}`)
}

function normalizeArgumentsDescLine(str) {
  return `${str ?? ''}`
    .trim()
    .replace(/^[\-*•]+\s*/, '')
    .replace(/^\d+\s*[\.\)、]\s*/, '')
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩⓵⓶⓷⓸⓹⓺⓻⓼⓽⓾]\s*/, '')
}

function parseSurgeArgumentsDescLine(str, keys = []) {
  const line = normalizeArgumentsDescLine(str)
  if (!line) return null
  const keyPattern = keys.length > 0 ? keys.map(escapeRegExp).join('|') : '[^:：\\n]+'
  const matched = line.match(new RegExp(`^(${keyPattern})\\s*[:：]\\s*([\\s\\S]+)$`))
  if (!matched) return null
  return {
    key: matched[1].trim(),
    desc: matched[2].trim(),
  }
}

function parseSurgeArgumentsDesc(str, keys = []) {
  str = `${str ?? ''}`.replace(/\\n/g, '\n')
  const map = {}
  const keyPattern = keys.length > 0 ? keys.map(escapeRegExp).join('|') : '[^:\\n]+'
  const regex = new RegExp(`(?:^|\\n)(${keyPattern}):\\s*`, 'g')
  const matches = [...str.matchAll(regex)]
  for (let i = 0; i < matches.length; i++) {
    const key = matches[i][1].trim()
    const start = matches[i].index + matches[i][0].length
    const end = i + 1 < matches.length ? matches[i + 1].index : str.length
    const value = str.slice(start, end).trim()
    if (key && value) map[key] = value
  }
  str.split(/\r?\n/).forEach(line => {
    const parsed = parseSurgeArgumentsDescLine(line, keys)
    if (parsed?.key && parsed?.desc && !map[parsed.key]) {
      map[parsed.key] = parsed.desc
    }
  })
  return map
}

function applySurgeArgumentsDesc(args, rawDesc) {
  const descMap = parseSurgeArgumentsDesc(
    rawDesc,
    args.map(item => item.key)
  )
  args.forEach(item => {
    const desc = descMap[item.key]
    if (!desc) return
    const { tag } = parseArgumentTagFields(item.tag)
    const firstLine = desc.split(/\r?\n/)[0].trim()
    item.tag = `tag=${tag && tag !== item.key ? tag : firstLine || item.key}, desc=${escapeArgumentDesc(desc)}`
  })
}

function rewriteArgumentTagKey(tag, oldKey, newKey) {
  if (!tag || oldKey === newKey) return tag
  return tag.replace(new RegExp(`(tag|desc)=${escapeRegExp(oldKey)}(?=,|$)`, 'g'), `$1=${newKey}`)
}

//loon的input select互动按钮解析
function getInputInfo(x, box) {
  x = x.replace(/\s*=\s*/, '=')
  ;/^#!.+=.+/.test(x) ? (a = x.replace(/^#!/, '').match(/.+?=/)[0]) : ''
  ;/^#!.+=.+/.test(x) ? (b = x.replace(/^#!/, '').replace(a, '')) : ''
  box.push({ a, b })
}

//名字简介解析
function getModInfo(x) {
  const regex = /^#!\s*([^\s]+?)\s*=\s*(.+)/
  let key = x.match(regex)[1] == 'keyword' ? 'category' : x.match(regex)[1]
  let value = x.match(regex)[2]
  modInfoObj[key] = value
  //console.log(key)
}

//获取可莉图标集
async function getIcon(icon) {
  let url = 'https://raw.githubusercontent.com/luestr/IconResource/main/KeLee_icon.json'
  let kicon = $.getjson('Parser_Kelee_icon')
  if (!kicon) {
    kicon = $.toObj((await http(url)).body)['icons']
    $.setjson(kicon, 'Parser_Kelee_icon')
  }
  for (let i = 0; i < kicon.length; i++) {
    if (kicon[i].name == icon) return kicon[i].url
  }
  kicon = $.toObj((await http(url)).body)['icons']
  $.setjson(kicon, 'Parser_Kelee_icon')
  for (let i = 0; i < kicon.length; i++) {
    if (kicon[i].name == icon) return kicon[i].url
  }
  return 'icon not found'
}

//reject
function rw_reject(x, mark) {
  let noteK = isNoteK(x)
  let rwptn = x
    .replace(/^#/, '')
    .split(/\s+/)[0]
    .replace(/^"(.+)"$/, '$1')
  let rwtype = x.match(/reject(-\w+)?$/i)[0].toLowerCase()

  rwBox.push({ mark, noteK, rwptn, rwvalue: '-', rwtype })
}

//重定向
function rw_redirect(x, mark) {
  let noteK = isNoteK(x)
  x = x.replace(/\s{2,}/g, ' ')
  let redirect_type = x.match(/\s302|\s307|\sheader\s|\sheader$/)[0].replace(/\s/g, '')
  let xArr = x.split(/\s/)
  let rw_typeInNum = xArr.indexOf(redirect_type)
  let rwptn, rwvalue, rwtype
  if (rw_typeInNum == '2' && xArr.length == 3) {
    rwptn = xArr[0].replace(/^#/, '').replace(/^"(.+)"$/, '$1')
    rwvalue = xArr[1]
    rwtype = xArr[2]
  }

  if (rw_typeInNum == '1' && xArr.length == 3) {
    rwptn = xArr[0].replace(/^#/, '').replace(/^"(.+)"$/, '$1')
    rwvalue = xArr[2]
    rwtype = xArr[1]
  }

  if (rw_typeInNum == '2' && xArr.length == 4) {
    rwptn = xArr[0].replace(/^#/, '').replace(/^"(.+)"$/, '$1')
    rwvalue = xArr[3]
    rwtype = xArr[2]
  }
  rwBox.push({ mark, noteK, rwptn, rwvalue, rwtype })
}

//script
function getJsInfo(x, regex, parserRegex) {
  parserRegex =
    typeof parserRegex != 'undefined'
      ? parserRegex
      : /script-name\s*=/.test(x)
        ? panelRegex
        : /script-path\s*=/.test(x)
          ? jsRegex
          : /\s(data-type|data|data-path)\s*=/.test(x)
            ? mockRegex
            : ''
  if (regex.test(x)) {
    return x.split(regex)[1].split(parserRegex)[0]
  } else {
    return ''
  }
}

function reJsValue(target, nvalue, jsname, ori, orivalue) {
  let q = orivalue
  if (target != 'null') {
    for (let i = 0; i < target.length; i++) {
      let elem = target[i].trim()
      if (jsname.indexOf(elem) != -1 || ori.indexOf(elem) != -1) {
        q = nvalue[i]
        return q
      }
    } //for
  }
  return q
} //reJsValue

function getQxReInfo(x, y, mark) {
  let noteK = isNoteK(x)
  let retype = /\surl\s+request-/i.test(x) ? 'request' : 'response'
  let jstype = 'http-' + retype
  let hdorbd = /\surl\s+re[^\s]+?-header\s/i.test(x) ? 'header' : 'body'
  let breakpoint = retype + '-' + hdorbd
  let jsptn = x.split(/\s+url\s+re/)[0].replace(/^#/, '')
  let jsname = /body/.test(hdorbd) ? 'replaceBody' : 'replaceHeader'
  let jsurl = /header/.test(hdorbd)
    ? 'https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/scripts/replace-header.js'
    : 'https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/scripts/replace-body.js'
  let rearg1 = x.split(breakpoint)[1].trim()
  let rearg2 = x.split(breakpoint)[2].trim()
  let jsarg = encodeURIComponent(rearg1 + '->' + rearg2)
  let rebody = /body/.test(hdorbd) ? 'true' : ''
  let size = /body/.test(hdorbd) ? '-1' : ''
  jsBox.push({ mark, noteK, jsname, jstype, jsptn, jsurl, rebody, size, timeout: '30', jsarg, ori: x, num: y })
}

function getHn(x, arr, addMethod, toggleKey = '') {
  let hnBox2 = x
    .replace(/\s|%.+%/g, '')
    .split('=')[1]
    .split(/,/)
  for (let i = 0; i < hnBox2.length; i++) {
    hnBox2[i].length > 0 && arr.push(toggleKey ? { value: hnBox2[i], toggleKey } : hnBox2[i])
  } //for
  if (/%INSERT%/i.test(x)) return '%INSERT%'
  else return addMethod
}

function pieceHn(arr) {
  arr = arr.map(item => getHnValue(item))
  if (!isStashiOS && arr.length > 0) return arr.join(', ')
  else if (isStashiOS && arr.length > 0) return arr.join(`"\n    - "`)
  else return []
}

//查binary
async function isBinaryMode(url, name) {
  if (/proto/i.test(name)) {
    return 'true'
  } else if (/(?:tieba|youtube|bili|spotify|wyres|netease|DualSubs\.Subtitles\.Translate\.response)/i.test(url)) {
    if (binaryInfo.length > 0 && binaryInfo.some(item => item.url === url)) {
      for (let i = 0; i < binaryInfo.length; i++) {
        if (binaryInfo[i].url === url) {
          return binaryInfo[i].binarymode
          break
        }
      }
    } else {
      const res = (await http(url)).body
      if (res == undefined || res == null) {
        //$.log(JS_NAME);
        return ''
      } else if (res.includes('.bodyBytes')) {
        binaryInfo.push({ url, binarymode: 'true' })

        $.setjson(binaryInfo, 'Parser_binary_info')
        return 'true'
      } else {
        binaryInfo.push({ url, binarymode: '' })
        $.setjson(binaryInfo, 'Parser_binary_info')
        return ''
      }
    } //没有信息或者没有url的信息
  } else {
    return ''
  }
} //查binary

function getLoonMockType(contentType) {
  const mime = `${contentType ?? ''}`.split(';')[0].trim().toLowerCase()
  const mimeTypes = {
    'application/json': 'json',
    'text/json': 'json',
    'text/plain': 'text',
    'text/html': 'html',
    'text/css': 'css',
    'text/javascript': 'javascript',
    'application/javascript': 'javascript',
    'application/x-javascript': 'javascript',
    'application/x-www-form-urlencoded': 'form-data',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/jpeg': 'jpeg',
    'image/tiff': 'tiff',
    'image/svg+xml': 'svg',
    'video/mp4': 'mp4',
  }
  if (mimeTypes[mime]) return mimeTypes[mime]
  if (/json$/i.test(mime)) return 'json'
  return 'text'
}

//获取mock参数
function getMockInfo(x, mark, y, exact = false) {
  if (exact && isStashiOS) {
    // Read our canonical Surge fields without legacy filename/body heuristics or escape loss.
    const [pattern, ...tokens] = splitLegacyLoonV2Fields(x)
    const fields = Object.fromEntries(tokens.map(token => {
      const index = token.indexOf('=')
      const value = token.slice(index + 1)
      return [token.slice(0, index), value.startsWith('"') ? decodeSurgeQuotedField(value) : value]
    }))
    const field = name => fields[name] || ''
    const type = field('data-type')
    const data = field('data')
    const status = field('status-code')
    const header = field('header')
    const contentType = header.replace(/^Content-Type:/i, '')
    if (type === 'text' && (status === '200' || status === '404')) {
      // Canonical Surge Map Local shapes for Loon reject_dict/reject_array/empty reject.
      // Match the exact data string; never trim (a space is a real body) or guess from names.
      const isJson = contentType === 'application/json'
      const rejectType =
        status === '200' && isJson && data === '{}' ? 'reject-dict' :
        status === '200' && isJson && data === '[]' ? 'reject-array' :
        data === '' && (!header || contentType === 'text/plain') ? (status === '404' ? 'reject' : 'reject-200') : ''
      if (rejectType) {
        rwBox.push({ mark: mark === '#' ? '' : mark, noteK: mark === '#' ? '#' : '', rwptn: pattern, rwvalue: '-', rwtype: rejectType })
        return
      }
    }
    if (type === 'tiny-gif') {
      if (status !== '200') return 'Stash reject-img 无法保留非 200 状态码'
      rwBox.push({ mark: mark === '#' ? '' : mark, noteK: mark === '#' ? '#' : '', rwptn: pattern, rwvalue: '-', rwtype: 'reject-img' })
      return
    }
    if (type === 'base64') return 'Stash echo-response 不支持解码 Base64 正文'
    if (type === 'file' && !/^https?:\/\//i.test(data)) return 'Stash 无法读取本地 Map Local 资源文件'
    const argument = `${type === 'file' ? 'url' : 'text'}=${encodeURIComponent(data)}&status-code=${status}` +
      `&type=${encodeURIComponent(contentType || 'text/plain')}`
    jsBox.push({
      mark: mark === '#' ? '' : mark,
      noteK: mark === '#' ? '#' : '',
      jsname: `echoResponse${y}`,
      jstype: 'http-request',
      jsptn: pattern,
      jsurl: 'https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/scripts/echo-response.js',
      jsarg: encodeURIComponent(argument),
      timeout: '60',
      ori: x,
      num: y,
    })
    return
  }
  let noteK = isNoteK(x)
  let mockptn, mockurl, mockheader, mocktype, mockstatus, oritype, datapath, data, mockbase64
  let hasDataPath = false
  let hasData = false
  if (/url\s+echo-response\s/.test(x)) {
    mockptn = x.split(/\s+url\s+/)[0]
    mockurl = x.split(/\s+echo-response\s+/)[2]
    mocktype = 'file'
    const contentType = x.split(/\s+echo-response\s+/)[1]
    mockheader = '&contentType=' + encodeURIComponent(contentType)
    oritype = getLoonMockType(contentType)
  }

  if (/\sdata\s*=\s*"|\sdata-type=/.test(x)) {
    mockptn = x
      .split(/\s+/)[0]
      .replace(/^#/g, '')
      .replace(/^"(.+)"$/, '$1')
    hasDataPath = /\sdata-path\s*=/.test(x)
    hasData = /\sdata\s*=/.test(x)
    datapath = getJsInfo(x, /\s+data-path\s*=\s*/).replace(/^"(.*)"$/, '$1')
    data = getJsInfo(x, /\s+data\s*=\s*/).replace(/^"(.*)"$/, '$1')
    mockurl = data || datapath
    mockbase64 = getJsInfo(x, /\s+mock-data-is-base64\s*=\s*/)
    mocktype = getJsInfo(x, /\s+data-type\s*=\s*/) || 'file'
    oritype = mocktype
    mockstatus = getJsInfo(x, /\s+status-code\s*=\s*/)
    mockheader = getJsInfo(x, /\s+header\s*=\s*/).replace(/^"(.+)"$/, '$1')
    if (/\smock-response-body\s/.test(x)) {
      // Loon data-type: body的类型，json,text,css,html,javascript,plain,png,gif,jpeg,tiff,svg,mp4,form-data 应该设置对应的 Content-Type
      switch (mocktype) {
        case 'json':
          mockheader = 'Content-Type:application/json'
          break
        case 'text':
          mockheader = 'Content-Type:text/plain'
          break
        case 'css':
          mockheader = 'Content-Type:text/css'
          break
        case 'html':
          mockheader = 'Content-Type:text/html'
          break
        case 'javascript':
          mockheader = 'Content-Type:text/javascript'
          break
        case 'plain':
          mockheader = 'Content-Type:text/plain'
          break
        case 'png':
          mockheader = 'Content-Type:image/png'
          break
        case 'gif':
          mockheader = 'Content-Type:image/gif'
          break
        case 'jpeg':
          mockheader = 'Content-Type:image/jpeg'
          break
        case 'tiff':
          mockheader = 'Content-Type:image/tiff'
          break
        case 'svg':
          mockheader = 'Content-Type:image/svg+xml'
          break
        case 'mp4':
          mockheader = 'Content-Type:video/mp4'
          break
        case 'form-data':
          mockheader = 'Content-Type:application/x-www-form-urlencoded'
          break
      }
      mocktype = datapath ? 'file' : 'text'
      if (mockbase64) {
        // Surge 的 base64 仅支持内容
        mocktype = 'base64'
      }
    } else if (/\smock-request-body\s/.test(x)) {
      if (targetApp === 'surge-module' || targetApp === 'shadowrocket-module') {
        const e = `暂不支持 Mock Request Body:\n${x}`
        console.log(e)
        shNotify(e)
        return
      }
    }
    if (oritype === 'base64') {
      mockbase64 = true
      // Surge uses data-type=base64 to describe the encoding, while Loon
      // expects a real body type (json/text/png/...) plus a separate
      // mock-data-is-base64 flag. Infer the Loon body type from the source
      // Content-Type instead of emitting the invalid type "base64".
      oritype = getLoonMockType(mockheader.replace(/^Content-Type\s*:\s*/i, ''))
    }
  }
  switch (targetApp) {
    case 'surge-module':
    case 'shadowrocket-module':
      if (mockbase64 && datapath) {
        const e = `暂不支持远程 base64:\n${x}`
        console.log(e)
        shNotify(e)
        return
      } else {
        mockBox.push({ mark, noteK, mockptn, mockurl, mockheader, mockstatus, mocktype, ori: x, mocknum: y })
      }
      break
    case 'loon-plugin':
      mockBox.push({
        mark,
        noteK,
        mockptn,
        data,
        datapath,
        hasData,
        hasDataPath,
        mockurl,
        mockstatus,
        mocktype: oritype,
        mockbase64,
        ori: x,
        mocknum: y,
      })
      break
    case 'stash-stoverride':
      let mfile = mocktype == 'file' ? mockurl.substring(mockurl.lastIndexOf('/') + 1) : mockurl
      let m2rType
      if (/dict|^\{\}$/i.test(mfile)) m2rType = 'reject-dict'
      else if (/array|^\[\]$/i.test(mfile)) m2rType = 'reject-array'
      else if (/200|blank|^[\s\S]?$/i.test(mfile)) m2rType = 'reject-200'
      else if (/img|tinygif/i.test(mfile) || mocktype == 'tiny-gif') m2rType = 'reject-img'
      else m2rType = null
      let jsname =
        mocktype == 'file' ? mockurl.substring(mockurl.lastIndexOf('/') + 1, mockurl.lastIndexOf('.')) : 'echoResponse'
      m2rType != null && rwBox.push({ mark, noteK, rwptn: mockptn, rwvalue: '-', rwtype: m2rType })

      let proto
      if (m2rType == null && mocktype == 'file') {
        proto = isStashiOS ? 'true' : ''
        mockheader =
          mockheader != '' && !/&contentType=/.test(mockheader)
            ? '&header=' + encodeURIComponent(mockheader)
            : mockheader != '' && /&contentType=/.test(mockheader)
              ? mockheader
              : ''
        if (keepHeader == false) mockheader = ''

        mockurl = `http://script.hub/convert/_start_/${mockurl}/_end_/${mfile}?type=mock&target-app=${targetApp}&headers=${encodeURIComponent(
          decodeURIComponent(queryObject.headers || '')
        )}${mockheader}${sufkeepHeader}${sufjsDelivr}`
        jsBox.push({
          mark,
          noteK,
          jsname,
          jstype: 'http-request',
          jsptn: mockptn,
          jsurl: mockurl,
          proto,
          timeout: '60',
          ori: x,
          num: y,
        })
      } else if (m2rType == null && mocktype != 'file') {
        jsurl = 'https://raw.githubusercontent.com/Script-Hub-Org/Script-Hub/main/scripts/echo-response.js'
        mockstatus = mockstatus ? '&status-code=' + mockstatus : ''
        jsarg = `${mocktype}=` + encodeURIComponent(mockurl) + mockstatus
        jsBox.push({
          mark,
          noteK,
          jsname,
          jstype: 'http-request',
          jsptn: mockptn,
          jsurl,
          jsarg,
          timeout: '60',
          ori: x,
          num: y,
        })
      }
      break
  } //switch
} //获取Mock参数

function istrue(str) {
  if (str == true || str == 1 || str == 'true' || str == '1') {
    return true
  } else {
    return false
  }
}

function isJsCon(x, arr) {
  if (arr != null) {
    for (let i = 0; i < arr.length; i++) {
      const elem = arr[i].trim()
      if (x.indexOf(elem) != -1) {
        return true
      }
    } //循环结束
  } //if (arr != null)
} //isJsCon结束

function toJsc(jsurl, jscStatus, jsc2Status, jsfrom) {
  if (jscStatus == true || jsc2Status == true) {
    let jsFileName = jsurl.substring(jsurl.lastIndexOf('/') + 1, jsurl.lastIndexOf('.'))
    return (jsurl = jsPre + jsurl + jsSuf.replace(/_yuliu_/, jsFileName).replace(/_js_from_/, jsfrom))
  } else {
    return jsurl
  }
}

function shNotify(box) {
  noNtf == false &&
    box.length > 0 &&
    $.msg(JS_NAME, notifyName + ' 点击通知查看详情', box, { url: url + '&openMsgHtml=true' })
}

function getPolicy(str) {
  let commaNum = str.lastIndexOf(',')
  let bracesNum = str.lastIndexOf('}')
  let roundNum = str.lastIndexOf(')')
  if (/,\s*\{\{\{[^,]+\}\}\}$/.test(str)) {
    return str.match(/\{\{\{[^,]+\}\}\}$/)[0]
  } else if (commaNum > bracesNum && commaNum > roundNum) {
    return str.substring(str.lastIndexOf(',') + 1).trim()
  } else {
    return ''
  }
}

function parseArguments(str, noteK = '') {
  if (/#!arguments/.test(str)) {
    const queryString = str.split(/#!arguments\s*=\s*/)[1] //获取查询字符串部分
    const items = splitTopLevel(queryString, ',')

    for (let i = 0; i < items.length; i++) {
      const [rawKey, rawValue] = splitFirstTopLevel(items[i], ':')
      if (!rawKey || !rawValue) continue
      const key = stripWrapQuote(rawKey)
      const value = rawValue.trim()
      const type = /^(true|false)$/i.test(stripWrapQuote(value)) ? 'switch' : 'input'
      const tag = `tag=${key}, desc=${key}`

      sgArg.push({ key, value, type, tag, noteK }) //将键值对添加到对象中

      if (stripWrapQuote(value) == 'hostname') {
        hn2 = true
        hn2name = '{{{' + key + '}}}'
      }
    }
  } else {
    const matched = str.match(/^([^=]+?)\s*=\s*(.+)$/)
    if (!matched) return
    const rawKey = matched[1]
    const rawRest = matched[2]
    const parts = splitTopLevel(rawRest, ',')
    const key = rawKey.trim()
    const type = `${parts.shift() || ''}`.trim()
    const tagIndex = parts.findIndex(item => /^\s*(?:tag|desc)\s*=/.test(item))
    const valueParts = tagIndex === -1 ? parts : parts.slice(0, tagIndex)
    const tagParts = tagIndex === -1 ? [] : parts.slice(tagIndex)
    const value = type == 'select' ? valueParts[0] : valueParts.join(',')
    const options = normalizeArgumentOptions(valueParts)
    const tag = tagParts.join(', ') || `tag=${key}, desc=${key}`

    sgArg.push({ key, value, type, options, tag, noteK })

    if (stripWrapQuote(value) == 'hostname') {
      hn2 = true
      hn2name = '{{{' + key + '}}}'
    }
  }
}

function parseQueryString(url) {
  const queryString = url.split('?')[1] //获取查询字符串部分
  const regex = /([^=&]+)=([^&]*)/g //匹配键值对的正则表达式
  const params = {}
  let match

  while ((match = regex.exec(queryString))) {
    const key = decodeURIComponent(match[1]) //解码键
    const value = decodeURIComponent(match[2]) //解码值
    params[key] = value //将键值对添加到对象中
  }

  return params
}
// 请求
async function http(url, opts = {}) {
  const http_start = Date.now()
  let timeout = HTTP_TIMEOUT + 1 * 1000
  timeout = $.isSurge() ? timeout / 1000 : timeout
  const reqOpts = {
    timeout,
    url,
    ...opts,
  }
  let timeoutTimer
  try {
    const res = await Promise.race([
      $.http.get(reqOpts),
      new Promise((_, reject) => {
        timeoutTimer = setTimeout(() => reject(new Error('timeout')), HTTP_TIMEOUT)
      }),
    ])
    $.log(`⏱ 请求耗时：${Math.round(((Date.now() - http_start) / 1000) * 100) / 100} 秒\n  └ ${reqOpts.url}`)
    return res
  } catch (e) {
    $.logErr(e)
    let msg = String($.lodash_get(e, 'message') || e)
    let info
    if (msg.includes('timeout')) {
      info = `请求超时(${Math.round((HTTP_TIMEOUT / 1000) * 100) / 100} 秒)`
    } else {
      throw new Error(e)
    }
    throw new Error(info)
  } finally {
    if (timeoutTimer) clearTimeout(timeoutTimer)
  }
}
function parseJsonPath(_path) {
  const path = _path.trim()
  const output = []
  const regex = /\.?([^\.\[\]]+)|\[(['"])(.*?)\2\]|\[(\d+)\]/g
  let match

  while ((match = regex.exec(path)) !== null) {
    if (match[1] !== undefined) {
      // 匹配点符号或初始键
      output.push(match[1])
    } else if (match[3] !== undefined) {
      // 匹配带引号的括号表示法
      output.push(match[3])
    } else if (match[4] !== undefined) {
      // 数组索引，转换为整数
      output.push(parseInt(match[4], 10))
    }
  }
  return output
}

// 解析规则
function parseRule(input) {
  // 分析器
  class Tokenizer {
    constructor(input) {
      this.input = input
      this.position = 0
      this.tokens = []
    }

    isWhitespace(char) {
      return /\s/.test(char)
    }

    isDelimiter(char) {
      return ['(', ')', ','].includes(char)
    }

    tokenize() {
      // console.log('=== 开始词法分析 ===')
      while (this.position < this.input.length) {
        let currentChar = this.input[this.position]

        if (this.isWhitespace(currentChar)) {
          this.position++
          continue
        }

        if (currentChar === '(') {
          this.tokens.push({ type: 'LPAREN', value: '(' })
          // console.log(`Token: LPAREN '(' at position ${this.position}`)
          this.position++
          continue
        }

        if (currentChar === ')') {
          this.tokens.push({ type: 'RPAREN', value: ')' })
          // console.log(`Token: RPAREN ')' at position ${this.position}`)
          this.position++
          continue
        }

        if (currentChar === ',') {
          this.tokens.push({ type: 'COMMA', value: ',' })
          // console.log(`Token: COMMA ',' at position ${this.position}`)
          this.position++
          continue
        }

        // 收集单词
        let start = this.position
        while (
          this.position < this.input.length &&
          !this.isWhitespace(this.input[this.position]) &&
          !this.isDelimiter(this.input[this.position])
        ) {
          this.position++
        }
        let value = this.input.slice(start, this.position)
        this.tokens.push({ type: 'WORD', value })
        // console.log(`Token: WORD '${value}' from position ${start} to ${this.position}`)
      }
      // console.log('=== 词法分析完成 ===')
      return this.tokens
    }
  }

  // 语法分析器
  class Parser {
    constructor(tokens) {
      this.tokens = tokens
      this.position = 0

      // 定义逻辑运算符及其元数
      this.LOGICAL_OPERATORS = {
        AND: 'n',
        OR: 'n',
        NOT: 1,
      }

      // 定义值运算符
      this.VALUE_OPERATORS = [
        'DOMAIN',
        'DOMAIN-SUFFIX',
        'DOMAIN-KEYWORD',
        'DOMAIN-SET',
        'DOMAIN-WILDCARD',
        'IP-CIDR',
        'IP-CIDR6',
        'GEOIP',
        'IP-ASN',
        'RULE-SET',
        'URL-REGEX',
        'USER-AGENT',
        'PROCESS-NAME',
        'SUBNET',
        'DEST-PORT',
        'DST-PORT',
        'IN-PORT',
        'SRC-PORT',
        'SRC-IP',
        'PROTOCOL',
        'NETWORK',
        'SCRIPT',
        'CELLULAR-RADIO',
        'HOSTNAME-TYPE',
        'DEVICE-NAME',
        'DOMAIN-REGEX',
        'GEOSITE',
        'IP-SUFFIX',
        'SRC-GEOIP',
        'SRC-IP-ASN',
        'SRC-IP-CIDR',
        'SRC-IP-SUFFIX',
        'IN-TYPE',
        'IN-USER',
        'IN-NAME',
        'PROCESS-PATH',
        'PROCESS-PATH-REGEX',
        'PROCESS-NAME-REGEX',
        'UID',
        'DSCP',
        'SUB-RULE',
        'MATCH',
      ]

      // 路由策略
      this.ROUTING_POLICIES = [
        input.match(/,\s*([^,]+?)\s*(\s*,\s*(pre-matching|no-resolve|extended-matching)\s*)*?\s*$/)?.[1],
      ]

      // 规则匹配参数
      this.MATCHING_PARAMETERS = [
        { name: 'no-resolve', flag: 'noResolve' },
        { name: 'extended-matching', flag: 'extendedMatching' },
        { name: 'src', flag: 'src' },
        { name: 'pre-matching', flag: 'preMatching' },
      ]
    }

    peek(offset = 0) {
      return this.tokens[this.position + offset]
    }

    consume() {
      const token = this.tokens[this.position++]
      // console.log(`Consume: ${token.type} '${token.value}' at position ${this.position - 1}`)
      return token
    }

    expect(type, value = null) {
      const token = this.consume()
      if (!token || token.type !== type || (value !== null && token.value !== value)) {
        throw new Error(
          `期望 ${value !== null ? `'${value}'` : type}，但得到 '${token ? token.value : 'EOF'}'，在位置 ${
            this.position
          }`
        )
      }
      return token
    }

    parse() {
      // console.log('=== 开始语法分析 ===')
      if (this.tokens.length === 0) {
        throw new Error('输入为空')
      }
      const expr = this.parseExpression()

      // 检查是否有剩余的路由策略
      if (this.position < this.tokens.length) {
        const remainingTokens = this.tokens.slice(this.position)
        if (
          remainingTokens.length >= 2 &&
          remainingTokens[0].type === 'COMMA' &&
          this.ROUTING_POLICIES.includes(remainingTokens[1].value.toUpperCase())
        ) {
          this.consume() // 消费逗号
          const routingPolicyToken = this.consume()
          expr.routingPolicy = routingPolicyToken.value.toUpperCase()
        } else {
          throw new Error(`意外的令牌 '${this.peek().value}' 在位置 ${this.position}`)
        }
      }

      // console.log('=== 语法分析完成 ===')
      return expr
    }

    parseExpression() {
      const token = this.peek()
      // console.log(`Parsing expression at position ${this.position}: ${token ? token.value : 'EOF'}`)

      if (!token) {
        throw new Error('意外的输入结束')
      }

      if (token.type === 'LPAREN') {
        this.consume() // 消费 '('
        const exprList = this.parseExpressionList()
        this.expect('RPAREN') // 消费 ')'

        // 如果表达式列表只有一个元素，返回该元素，否则返回列表
        if (exprList.length === 1) {
          return exprList[0]
        } else {
          return exprList
        }
      } else if (token.type === 'WORD') {
        const operator = this.consume().value.toUpperCase()

        // 检查是否是逻辑运算符
        if (operator in this.LOGICAL_OPERATORS) {
          const node = { operator, type: 'LOGICAL', children: [] }

          // 消费逗号
          this.expect('COMMA')

          // 解析参数列表
          while (true) {
            const arg = this.parseExpression()
            node.children.push(arg)

            const nextToken = this.peek()
            if (nextToken && nextToken.type === 'COMMA') {
              // 前瞻检查逗号后是否为匹配参数或路由策略
              if (
                this.peek(1) &&
                this.peek(1).type === 'WORD' &&
                (this.ROUTING_POLICIES.includes(this.peek(1).value.toUpperCase()) ||
                  this.isMatchingParameter(this.peek(1).value))
              ) {
                break
              } else {
                this.consume()
              }
            } else {
              break
            }
          }

          // 处理匹配参数或路由策略
          while (this.peek() && this.peek().type === 'COMMA') {
            this.consume()
            const paramToken = this.consume()
            const paramName = paramToken.value.toLowerCase()

            if (this.ROUTING_POLICIES.includes(paramName.toUpperCase())) {
              node.routingPolicy = paramName.toUpperCase()
            } else if (this.isMatchingParameter(paramName)) {
              const matchingParam = this.MATCHING_PARAMETERS.find(p => p.name === paramName)
              node.flags = node.flags || {}
              // 初始化 flags 对象
              if (!node.flagsInitialized) {
                this.MATCHING_PARAMETERS.forEach(param => {
                  node.flags[param.flag] = false
                })
                node.flagsInitialized = true
              }
              // 设置对应的 flags 值为 true
              node.flags[matchingParam.flag] = true
            } else {
              console.warn(`未知的规则匹配参数: ${paramName}`)
            }
          }

          return node
        }

        // 检查是否是值运算符
        if (this.VALUE_OPERATORS.includes(operator)) {
          let value = null

          // 初始化 flags 对象，默认包含所有匹配参数，值为 false
          let flags = {}
          this.MATCHING_PARAMETERS.forEach(param => {
            flags[param.flag] = false
          })

          // 消费逗号
          this.expect('COMMA')

          value = this.collectValue()

          while (this.peek() && this.peek().type === 'COMMA') {
            // 前瞻检查逗号后是否为匹配参数或路由策略
            if (
              this.peek(1) &&
              this.peek(1).type === 'WORD' &&
              (this.ROUTING_POLICIES.includes(this.peek(1).value.toUpperCase()) ||
                this.isMatchingParameter(this.peek(1).value))
            ) {
              this.consume()
              const paramToken = this.consume()
              const paramName = paramToken.value.toLowerCase()

              if (this.ROUTING_POLICIES.includes(paramName.toUpperCase())) {
                flags.routingPolicy = paramName.toUpperCase()
              } else if (this.isMatchingParameter(paramName)) {
                const matchingParam = this.MATCHING_PARAMETERS.find(p => p.name === paramName)
                flags[matchingParam.flag] = true
              } else {
                console.warn(`未知的规则匹配参数: ${paramName}`)
              }
            } else {
              break
            }
          }

          const node = { operator, type: 'VALUE', value, flags }
          // console.log(`Parsed value condition: ${JSON.stringify(node)}`)
          return node
        }

        throw new Error(`未知的操作符 '${operator}' 在位置 ${this.position}`)
      } else {
        throw new Error(`意外的令牌 '${token.value}' 在位置 ${this.position}`)
      }
    }

    parseExpressionList() {
      const expressions = []

      while (true) {
        const expr = this.parseExpression()
        expressions.push(expr)

        if (this.peek() && this.peek().type === 'COMMA') {
          this.consume()
          if (this.peek() && this.peek().type === 'RPAREN') {
            break
          }
        } else {
          break
        }
      }

      return expressions
    }

    isMatchingParameter(paramName) {
      return this.MATCHING_PARAMETERS.some(p => p.name === paramName.toLowerCase())
    }

    collectValue() {
      let value = ''
      let depth = 0
      // console.log(`Collecting value starting at position ${this.position}`)
      while (this.position < this.tokens.length) {
        const token = this.peek()
        if (token.type === 'LPAREN') {
          depth++
          this.consume()
          value += '('
        } else if (token.type === 'RPAREN') {
          if (depth === 0) {
            break
          }
          depth--
          this.consume()
          value += ')'
        } else if (token.type === 'COMMA' && depth === 0) {
          break
        } else {
          value += token.value
          this.consume()
        }
      }
      // console.log(`Collected value: '${value}'`)
      return value
    }
  }

  function checkBalancedParentheses(input) {
    let stack = []
    for (let i = 0; i < input.length; i++) {
      const char = input[i]
      if (char === '(') {
        stack.push(i)
      } else if (char === ')') {
        if (stack.length === 0) {
          return { balanced: false, position: i }
        }
        stack.pop()
      }
    }
    if (stack.length > 0) {
      return { balanced: false, position: stack.pop() }
    }
    return { balanced: true }
  }
  // console.log('=== 开始解析规则 ===')
  const balanceCheck = checkBalancedParentheses(input)
  if (!balanceCheck.balanced) {
    throw new Error(`括号不匹配，在位置 ${balanceCheck.position} 处发现错误。`)
  }

  try {
    const tokenizer = new Tokenizer(input)
    const tokens = tokenizer.tokenize()

    const parser = new Parser(tokens)
    const tree = parser.parse()
    return tree
  } catch (e) {
    throw new Error(`解析错误: ${e.message}`)
    return null
  }
}
// 生成规则
function generateRule(node, platform, flags = {}) {
  // 平台特性配置（保持不变）
  const platformFeatures = {
    mihomo: {
      supportsExtendedMatching: true,
      supportsNoResolve: true,
      supportsPreMatching: true,
      supportsSrc: true,
      rejectPolicyRegex: /^REJECT(-[A-Z]+)*$/,
    },
    surge: {
      supportsExtendedMatching: false,
      supportsNoResolve: true,
      supportsPreMatching: true,
      supportsSrc: false,
      rejectPolicyRegex: /^REJECT(-[A-Z]+)*$/,
    },
    loon: {
      supportsExtendedMatching: false,
      supportsNoResolve: false,
      supportsPreMatching: false,
      supportsSrc: false,
      rejectPolicyRegex: /^REJECT(-[A-Z]+)*$/,
    },
  }

  const FLAG_SUPPORTED_TYPES = {
    extendedMatching: ['RULE-SET', 'DOMAIN-SET', 'DOMAIN-KEYWORD', 'DOMAIN-SUFFIX', 'DOMAIN', 'URL-REGEX'],
    noResolve: ['IP-CIDR', 'IP-CIDR6', 'GEOIP', 'IP-ASN', 'RULE-SET'],
    src: ['IP-CIDR', 'IP-CIDR6', 'GEOIP', 'IP-ASN', 'IP-SUFFIX'],
    preMatching: [
      'DOMAIN',
      'DOMAIN-SUFFIX',
      'DOMAIN-KEYWORD',
      'DOMAIN-SET',
      'DOMAIN-WILDCARD',
      'IP-CIDR',
      'IP-CIDR6',
      'GEOIP',
      'IP-ASN',
      'SUBNET',
      'DEST-PORT',
      'SRC-PORT',
      'SRC-IP',
      'RULE-SET',

      'AND',
      'OR',
      'NOT',
    ],
  }

  const LOGICAL_OPERATORS_ARITY = {
    AND: 'n',
    OR: 'n',
    NOT: 1,
  }

  const LOGICAL_OPERATORS_PRECEDENCE = {
    NOT: 3,
    AND: 2,
    OR: 1,
  }
  function collectRuleOperators(children) {
    const operators = []
    flattenChildren(children).forEach(child => {
      if (!child?.operator) return
      operators.push(child.operator)
      if (child.type === 'LOGICAL') {
        operators.push(...collectRuleOperators(child.children))
      }
    })
    return operators
  }

  function inheritedValueFlags(node, inheritedFlags) {
    if (node.type !== 'VALUE') return {}
    return Object.fromEntries(
      Object.entries(inheritedFlags).filter(
        ([flag, isSet]) => isSet && flag !== 'preMatching' && FLAG_SUPPORTED_TYPES[flag]?.includes(node.operator)
      )
    )
  }

  function traverseTree(node, platform, parentOperator = null, root = false, inheritedFlags = {}) {
    const features = platformFeatures[platform]
    if (!features) {
      throw new Error(`未知的平台：${platform}`)
    }

    if (!node || !node.type) {
      console.log('节点缺少 type 属性或节点为 null:', node)
      return ''
    }

    const nodeFlags = {
      ...(node.flags || {}),
      ...(root ? flags : inheritedValueFlags(node, inheritedFlags)),
    }

    if (node.type === 'LOGICAL') {
      const operator = node.operator
      const arity = LOGICAL_OPERATORS_ARITY[operator]
      let hasPreMatching = Boolean(node.routingPolicy && nodeFlags.preMatching)

      // 检查是否有 pre-matching 标志
      if (hasPreMatching && node.routingPolicy) {
        // 验证 routingPolicy 是否符合 ^REJECT(-[A-Z]+)*$ 的格式
        if (!features.rejectPolicyRegex.test(node.routingPolicy)) {
          console.log(`pre-matching 只能与 REJECT 系列策略一起使用，当前策略为：${node.routingPolicy}`)
          hasPreMatching = false
        }
      }

      if (hasPreMatching) {
        // 检查所有子规则是否属于支持 pre-matching 的类型
        const notSupportedTypes = collectRuleOperators(node.children).filter(
          operatorName => !FLAG_SUPPORTED_TYPES.preMatching.includes(operatorName)
        )
        const allChildrenSupported = notSupportedTypes.length === 0

        if (!allChildrenSupported) {
          console.log(
            `逻辑运算符 ${operator} 中的所有子规则必须是支持 pre-matching 的类型, 但 ${notSupportedTypes.join(
              ', '
            )} 不支持`
          )
          hasPreMatching = false
        }
      }

      let childrenOutputs = []
      node.children.forEach(child => {
        flattenChildren(child).forEach(subChild => {
          const output = traverseTree(subChild, platform, operator, false, inheritedFlags)
          if (output !== '') {
            childrenOutputs.push(output)
          }
        })
      })

      let result = ''
      let modifiers = []

      if (arity === 1) {
        if (childrenOutputs.length !== 1) {
          throw new Error(`操作符 ${operator} 期望有 1 个子节点，但得到 ${childrenOutputs.length} 个`)
        }
        // 仅允许添加 pre-matching 标志
        if (nodeFlags) {
          const { extendedMatching, noResolve, preMatching, src } = nodeFlags
          if (extendedMatching || noResolve || src) {
            console.log(`操作符 ${operator} 不能添加 extended-matching、no-resolve 或 src 标志`)
          }
        }
        result = `${operator},(${childrenOutputs[0]})`
      } else if (arity === 'n') {
        const formattedChildren = childrenOutputs.map(output => {
          return needsParentheses({ operator: output.split(',')[0] }, operator) ? `(${output})` : output
        })
        result = `${operator},(${formattedChildren.join(',')})`
      } else {
        throw new Error(`未知的运算符元数：${arity}，操作符：${operator}`)
      }

      if (node.routingPolicy) {
        result += `,${node.routingPolicy}`
        if (hasPreMatching) {
          result += `,pre-matching`
        }
      }

      if (needsParentheses(node, parentOperator)) {
        result = `(${result})`
      }

      // console.log(`Processed LOGICAL node: ${node.operator}, result: ${result}`)

      return result
    } else if (node.type === 'VALUE') {
      if (['URL-REGEX', 'USER-AGENT'].includes(node.operator) && !/^['"].*['"]$/.test(node.value)) {
        node.value = `"${node.value}"`
      }
      let result = `${node.operator},${node.value}`

      if (nodeFlags) {
        let flagStrings = []

        for (const [flag, isSet] of Object.entries(nodeFlags)) {
          if (isSet) {
            const supportedTypes = FLAG_SUPPORTED_TYPES[flag]
            if (!supportedTypes) {
              console.log(`未知的标志类型：${flag}`)
              continue
            }
            if (!supportedTypes.includes(node.operator)) {
              console.log(`标志 ${flag} 不支持应用于规则类型 ${node.operator}`)
            } else {
              // 添加标志到 flagStrings
              switch (flag) {
                case 'extendedMatching':
                  flagStrings.push('extended-matching')
                  break
                case 'noResolve':
                  flagStrings.push('no-resolve')
                  break
                case 'preMatching':
                  // flagStrings.push('pre-matching')
                  break
                case 'src':
                  flagStrings.push('src')
                  break
                default:
                  console.log(`未知的标志类型：${flag}`)
              }
            }
          }
        }

        if (flagStrings.length > 0) {
          result += `,${flagStrings.join(',')}`
        }
      }

      // 根据标志类型决定是否包裹括号
      // ⚠️ extended-matching、no-resolve 不能附加到逻辑运算符上，但可以附加到规则类型上
      // pre-matching 可以附加到逻辑运算符上，已在 LOGICAL 节点处理
      result = `(${result})`

      // console.log(`Processed VALUE node: ${node.operator}, result: ${result}`)

      return result
    } else {
      console.log(`未知的节点类型: ${node.type}`)
      return ''
    }
  }

  function needsParentheses(node, parentOperator) {
    if (!parentOperator) {
      return false
    }

    const currentPrecedence = LOGICAL_OPERATORS_PRECEDENCE[node.operator]
    const parentPrecedence = LOGICAL_OPERATORS_PRECEDENCE[parentOperator]

    if (currentPrecedence === undefined) {
      return false
    }

    if (currentPrecedence <= parentPrecedence) {
      return true
    }
    if (node.operator === 'NOT') {
      return true
    }
    return false
  }

  function flattenChildren(children) {
    const result = []
    if (Array.isArray(children)) {
      children.forEach(child => {
        result.push(...flattenChildren(child))
      })
    } else if (children) {
      result.push(children)
    }
    return result
  }
  return traverseTree(node, platform, null, true, flags)
}

function modifyRule(input, platform, flags) {
  try {
    const tree = parseRule(input)
    if (tree) {
      return generateRule(tree, platform, flags)
    }
  } catch (e) {
    console.log(e)
    shNotify(`修改规则发生错误 ${e.message} 请查看日志`)
  }
}

// Surge 现在支持使用 ' 或 " 来包裹字段。当使用 ' 时，" 为合法字符，反之亦然

// Loon JQ 表达式 单引号包裹
// 1. 必须用单引号包裹
// 2. 无脑用单引号把 jq 表达式取出来, 里面是啥就是啥

// Loon json-replace 处理对象时是跟 json-add 一样的，处理数组时不一样(3K 会改)
// 123 是 "123"
// "123" 是 "\"123\""
// a 是 "a"
// "a" 是 "\"a\""
function parseLoonKey(v) {
  return v.replace(/\\x20/g, ' ')
}
// 123 是 123
// "123" 是 "123"
// a 是 "a"
// "a" 是 "a"
// 由于在解析配置是用空格分割各个参数，如果配置的参数中有空格，请使用\x20代替
function parseLoonValue(_v) {
  let v = _v.replace(/\\x20/g, ' ')
  if (/^".*"$/.test(v)) {
    // 双引号包裹的肯定是字符串
    v = v.replace(/^"(.*?)"$/, '$1')
  } else {
    try {
      v = JSON.parse(v)
    } catch (e) {
      console.log(`解析 Loon 值 ${v} 失败: ${e}`)
    }
  }
  return v
}
function done(...args) {
  $.log(`⏱ 总耗时：${Math.round(((Date.now() - script_start) / 1000) * 100) / 100} 秒`)
  $.done(...args)
}
// prettier-ignore
function Env(t,e){class s{constructor(t){this.env=t}send(t,e="GET"){t="string"==typeof t?{url:t}:t;let s=this.get;return"POST"===e&&(s=this.post),new Promise(((e,r)=>{s.call(this,t,((t,s,a)=>{t?r(t):e(s)}))}))}get(t){return this.send.call(this.env,t)}post(t){return this.send.call(this.env,t,"POST")}}return new class{constructor(t,e){this.name=t,this.http=new s(this),this.data=null,this.dataFile="box.dat",this.logs=[],this.isMute=!1,this.isNeedRewrite=!1,this.logSeparator="\n",this.encoding="utf-8",Object.assign(this,e)}getEnv(){return"undefined"!=typeof $environment&&$environment["surge-version"]?"Surge":"undefined"!=typeof $environment&&$environment["stash-version"]?"Stash":"undefined"!=typeof module&&module.exports?"Node.js":"undefined"!=typeof $task?"Quantumult X":"undefined"!=typeof $loon?"Loon":"undefined"!=typeof $rocket?"Shadowrocket":void 0}isNode(){return"Node.js"===this.getEnv()}isQuanX(){return"Quantumult X"===this.getEnv()}isSurge(){return"Surge"===this.getEnv()}isLoon(){return"Loon"===this.getEnv()}isShadowrocket(){return"Shadowrocket"===this.getEnv()}isStash(){return"Stash"===this.getEnv()}toObj(t,e=null){try{return JSON.parse(t)}catch{return e}}toStr(t,e=null){try{return JSON.stringify(t)}catch{return e}}getjson(t,e){let s=e;const r=this.getdata(t);if(r)try{s=JSON.parse(this.getdata(t))}catch{}return s}setjson(t,e){try{return this.setdata(JSON.stringify(t),e)}catch{return!1}}getScript(t){return new Promise((e=>{this.get({url:t},((t,s,r)=>e(r)))}))}runScript(t,e){return new Promise((s=>{let r=this.getdata("@chavy_boxjs_userCfgs.httpapi");r=r?r.replace(/\n/g,"").trim():r;let a=this.getdata("@chavy_boxjs_userCfgs.httpapi_timeout");a=a?1*a:20,a=e&&e.timeout?e.timeout:a;const[o,i]=r.split("@"),n={url:`http://${i}/v1/scripting/evaluate`,body:{script_text:t,mock_type:"cron",timeout:a},headers:{"X-Key":o,Accept:"*/*"},timeout:a};this.post(n,((t,e,r)=>s(r)))})).catch((t=>this.logErr(t)))}loaddata(){if(!this.isNode())return{};{this.fs=this.fs?this.fs:require("fs"),this.path=this.path?this.path:require("path");const t=this.path.resolve(this.dataFile),e=this.path.resolve(process.cwd(),this.dataFile),s=this.fs.existsSync(t),r=!s&&this.fs.existsSync(e);if(!s&&!r)return{};{const r=s?t:e;try{return JSON.parse(this.fs.readFileSync(r))}catch(t){return{}}}}}writedata(){if(this.isNode()){this.fs=this.fs?this.fs:require("fs"),this.path=this.path?this.path:require("path");const t=this.path.resolve(this.dataFile),e=this.path.resolve(process.cwd(),this.dataFile),s=this.fs.existsSync(t),r=!s&&this.fs.existsSync(e),a=JSON.stringify(this.data);s?this.fs.writeFileSync(t,a):r?this.fs.writeFileSync(e,a):this.fs.writeFileSync(t,a)}}lodash_get(t,e,s){const r=e.replace(/\[(\d+)\]/g,".$1").split(".");let a=t;for(const t of r)if(a=Object(a)[t],void 0===a)return s;return a}lodash_set(t,e,s){return Object(t)!==t?t:(Array.isArray(e)||(e=e.toString().match(/[^.[\]]+/g)||[]),e.slice(0,-1).reduce(((t,s,r)=>Object(t[s])===t[s]?t[s]:t[s]=Math.abs(e[r+1])>>0==+e[r+1]?[]:{}),t)[e[e.length-1]]=s,t)}getdata(t){let e=this.getval(t);if(/^@/.test(t)){const[,s,r]=/^@(.*?)\.(.*?)$/.exec(t),a=s?this.getval(s):"";if(a)try{const t=JSON.parse(a);e=t?this.lodash_get(t,r,""):e}catch(t){e=""}}return e}setdata(t,e){let s=!1;if(/^@/.test(e)){const[,r,a]=/^@(.*?)\.(.*?)$/.exec(e),o=this.getval(r),i=r?"null"===o?null:o||"{}":"{}";try{const e=JSON.parse(i);this.lodash_set(e,a,t),s=this.setval(JSON.stringify(e),r)}catch(e){const o={};this.lodash_set(o,a,t),s=this.setval(JSON.stringify(o),r)}}else s=this.setval(t,e);return s}getval(t){switch(this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":return $persistentStore.read(t);case"Quantumult X":return $prefs.valueForKey(t);case"Node.js":return this.data=this.loaddata(),this.data[t];default:return this.data&&this.data[t]||null}}setval(t,e){switch(this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":return $persistentStore.write(t,e);case"Quantumult X":return $prefs.setValueForKey(t,e);case"Node.js":return this.data=this.loaddata(),this.data[e]=t,this.writedata(),!0;default:return this.data&&this.data[e]||null}}initGotEnv(t){this.got=this.got?this.got:require("got"),this.cktough=this.cktough?this.cktough:require("tough-cookie"),this.ckjar=this.ckjar?this.ckjar:new this.cktough.CookieJar,t&&(t.headers=t.headers?t.headers:{},void 0===t.headers.Cookie&&void 0===t.cookieJar&&(t.cookieJar=this.ckjar))}get(t,e=(()=>{})){switch(t.headers&&(delete t.headers["Content-Type"],delete t.headers["Content-Length"],delete t.headers["content-type"],delete t.headers["content-length"]),t.params&&(t.url+="?"+this.queryStr(t.params)),this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":default:this.isSurge()&&this.isNeedRewrite&&(t.headers=t.headers||{},Object.assign(t.headers,{"X-Surge-Skip-Scripting":!1})),$httpClient.get(t,((t,s,r)=>{!t&&s&&(s.body=r,s.statusCode=s.status?s.status:s.statusCode,s.status=s.statusCode),e(t,s,r)}));break;case"Quantumult X":this.isNeedRewrite&&(t.opts=t.opts||{},Object.assign(t.opts,{hints:!1})),$task.fetch(t).then((t=>{const{statusCode:s,statusCode:r,headers:a,body:o,bodyBytes:i}=t;e(null,{status:s,statusCode:r,headers:a,body:o,bodyBytes:i},o,i)}),(t=>e(t&&t.error||"UndefinedError")));break;case"Node.js":let s=require("iconv-lite");this.initGotEnv(t),this.got(t).on("redirect",((t,e)=>{try{if(t.headers["set-cookie"]){const s=t.headers["set-cookie"].map(this.cktough.Cookie.parse).toString();s&&this.ckjar.setCookieSync(s,null),e.cookieJar=this.ckjar}}catch(t){this.logErr(t)}})).then((t=>{const{statusCode:r,statusCode:a,headers:o,rawBody:i}=t,n=s.decode(i,this.encoding);e(null,{status:r,statusCode:a,headers:o,rawBody:i,body:n},n)}),(t=>{const{message:r,response:a}=t;e(r,a,a&&s.decode(a.rawBody,this.encoding))}))}}post(t,e=(()=>{})){const s=t.method?t.method.toLocaleLowerCase():"post";switch(t.body&&t.headers&&!t.headers["Content-Type"]&&!t.headers["content-type"]&&(t.headers["content-type"]="application/x-www-form-urlencoded"),t.headers&&(delete t.headers["Content-Length"],delete t.headers["content-length"]),this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":default:this.isSurge()&&this.isNeedRewrite&&(t.headers=t.headers||{},Object.assign(t.headers,{"X-Surge-Skip-Scripting":!1})),$httpClient[s](t,((t,s,r)=>{!t&&s&&(s.body=r,s.statusCode=s.status?s.status:s.statusCode,s.status=s.statusCode),e(t,s,r)}));break;case"Quantumult X":;t.method=s,this.isNeedRewrite&&(t.opts=t.opts||{},Object.assign(t.opts,{hints:!1})),$task.fetch(t).then((t=>{const{statusCode:s,statusCode:r,headers:a,body:o,bodyBytes:i}=t;e(null,{status:s,statusCode:r,headers:a,body:o,bodyBytes:i},o,i)}),(t=>e(t&&t.error||"UndefinedError")));break;case"Node.js":let r=require("iconv-lite");this.initGotEnv(t);const{url:a,...o}=t;this.got[s](a,o).then((t=>{const{statusCode:s,statusCode:a,headers:o,rawBody:i}=t,n=r.decode(i,this.encoding);e(null,{status:s,statusCode:a,headers:o,rawBody:i,body:n},n)}),(t=>{const{message:s,response:a}=t;e(s,a,a&&r.decode(a.rawBody,this.encoding))}))}}time(t,e=null){const s=e?new Date(e):new Date;let r={"M+":s.getMonth()+1,"d+":s.getDate(),"H+":s.getHours(),"m+":s.getMinutes(),"s+":s.getSeconds(),"q+":Math.floor((s.getMonth()+3)/3),S:s.getMilliseconds()};/(y+)/.test(t)&&(t=t.replace(RegExp.$1,(s.getFullYear()+"").substr(4-RegExp.$1.length)));for(let e in r)new RegExp("("+e+")").test(t)&&(t=t.replace(RegExp.$1,1==RegExp.$1.length?r[e]:("00"+r[e]).substr((""+r[e]).length)));return t}queryStr(t){let e="";for(const s in t){let r=t[s];null!=r&&""!==r&&("object"==typeof r&&(r=JSON.stringify(r)),e+=`${s}=${r}&`)}return e=e.substring(0,e.length-1),e}msg(e=t,s="",r="",a){const o=t=>{switch(typeof t){case void 0:return t;case"string":switch(this.getEnv()){case"Surge":case"Stash":default:return{url:t};case"Loon":case"Shadowrocket":return t;case"Quantumult X":return{"open-url":t};case"Node.js":return}case"object":switch(this.getEnv()){case"Surge":case"Stash":case"Shadowrocket":default:{let e=t.url||t.openUrl||t["open-url"];return{url:e}}case"Loon":{let e=t.openUrl||t.url||t["open-url"],s=t.mediaUrl||t["media-url"];return{openUrl:e,mediaUrl:s}}case"Quantumult X":{let e=t["open-url"]||t.url||t.openUrl,s=t["media-url"]||t.mediaUrl,r=t["update-pasteboard"]||t.updatePasteboard;return{"open-url":e,"media-url":s,"update-pasteboard":r}}case"Node.js":return}default:return}};if(!this.isMute)switch(this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":default:$notification.post(e,s,r,o(a));break;case"Quantumult X":$notify(e,s,r,o(a));break;case"Node.js":}if(!this.isMuteLog){let t=["","==============📣系统通知📣=============="];t.push(e),s&&t.push(s),r&&t.push(r),console.log(t.join("\n")),this.logs=this.logs.concat(t)}}log(...t){t.length>0&&(this.logs=[...this.logs,...t]),console.log(t.join(this.logSeparator))}logErr(t,e){switch(this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":case"Quantumult X":default:this.log("",`❗️${this.name}, 错误!`,t);break;case"Node.js":this.log("",`❗️${this.name}, 错误!`,t.stack)}}wait(t){return new Promise((e=>setTimeout(e,t)))}done(t={}){switch(this.getEnv()){case"Surge":case"Loon":case"Stash":case"Shadowrocket":case"Quantumult X":default:$done(t);break;case"Node.js":process.exit(1)}}}(t,e)}
