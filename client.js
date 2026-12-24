window.__ModuleLoader__.load({
  id: 'dsh-custom-tools',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect } = React

    const NS = 'dsh-custom-tools'
    const STORAGE_KEY = 'dsh-custom-tools.visibility.v1'
    const CUSTOM_KEY = 'dsh-custom-tools.custom.v1'
    const AUTO_KEY = 'dsh-custom-tools.auto.v1'

    // Known capabilities. Primary selectors use stable aria-label prefixes;
    // hash classes are kept as fallback for builds that omit aria-label.
    const KNOWN_CAPS = [
      { id: 'accessMode',    labelKey: 'cap.accessMode',    selectors: ['button[aria-label^="访问模式"]', 'button.iWlSmW_trigger'] },
      { id: 'autoContinue',  labelKey: 'cap.autoContinue',  selectors: ['button[aria-label^="自动继续"]', 'button.dshAcIconBtn', 'button.dshAcModeTrigger'] },
      { id: 'prompt',        labelKey: 'cap.prompt',        selectors: ['button[data-dsh-prompt-entry]'] },
      { id: 'cuwin',         labelKey: 'cap.cuwin',         selectors: ['button[aria-label^="CUWin"]', 'button.wcu-composer-toggle'] },
      { id: 'designStudio',  labelKey: 'cap.designStudio',  selectors: ['button[aria-label^="设计台"]', 'button.ddp-ctog'] },
      { id: 'aiControl',     labelKey: 'cap.aiControl',     selectors: ['button[aria-label^="AI 控制电脑"]', 'button.dwmc-pill'] },
      { id: 'voiceInput',    labelKey: 'cap.voiceInput',    selectors: ['button[aria-label^="语音输入"]', 'button.dvi-btn', 'button.dvi-caret'] },
      { id: 'promptEnhance', labelKey: 'cap.promptEnhance', selectors: ['button[aria-label^="提示词增强"]', 'button.dsh-pe-btn'] },
    ]
    const COMPACT_HIDE = ['accessMode', 'autoContinue', 'prompt', 'cuwin', 'designStudio', 'aiControl']

    // Core actions and status displays are never switchable.
    const CORE_RE = /添加文件|选择模型|停止生成|发送消息|^发送$|生成中/
    const STATUS_RE = /轮|步|tok|缓存|上下文|任务|已用/

    function readJSON(key, fallback) {
      try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback } catch (_) { return fallback }
    }
    function writeJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)) } catch (_) {} }
    function cssEsc(s) { return String(s).replace(/"/g, '\\"') }
    function simpleHash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36) }

    let customCaps = readJSON(CUSTOM_KEY, [])   // [{id,label,selector}]
    let autoCaps = readJSON(AUTO_KEY, [])       // [{id,label,selector}]

    function allCaps() {
      const out = [], seen = new Set()
      for (const c of KNOWN_CAPS) { out.push(c); seen.add(c.id) }
      for (const c of customCaps) { if (!seen.has(c.id)) { out.push(c); seen.add(c.id) } }
      for (const c of autoCaps) { if (!seen.has(c.id)) { out.push(c); seen.add(c.id) } }
      return out
    }

    function readState() {
      const s = {}
      for (const c of allCaps()) s[c.id] = true
      const stored = readJSON(STORAGE_KEY, {})
      for (const k in stored) if (typeof stored[k] === 'boolean') s[k] = stored[k]
      return s
    }

    let state = readState()
    const listeners = new Set()

    function notify() { for (const fn of listeners) fn() }
    function commit(next) { state = next; writeJSON(STORAGE_KEY, state); notify() }
    function selectorsOf(c) { return c.selectors || (c.selector ? [c.selector] : []) }

    function setCap(id, visible) { commit({ ...state, [id]: !!visible }) }
    function showAll() { const n = {}; for (const c of allCaps()) n[c.id] = true; commit(n) }
    function compact() { const n = {}; for (const c of allCaps()) n[c.id] = !COMPACT_HIDE.includes(c.id); commit(n) }
    function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
    function getSnapshot() { return state }

    function buildCss(s) {
      const rules = []
      for (const c of allCaps()) {
        if (!s[c.id]) for (const sel of selectorsOf(c)) rules.push(sel + ' { display: none !important; }')
      }
      return rules.join(' ')
    }

    // ---- dynamic toolbar scan ----
    function findComposer() {
      // Anchor on the composer's primary (send/stop) button, then climb until the
      // button count plateaus — that node is the full toolbar container. Avoid
      // textarea: agent browsers inject a keyboard-proxy textarea outside the toolbar.
      const primary = document.querySelector('button[data-dsh-claude-part="composer-primary"], button.uV2eYG_primary')
      if (!primary) return null
      let n = primary, prev = -1, stable = 0
      for (let i = 0; i < 12 && n; i++) {
        const cnt = n.querySelectorAll('button').length
        if (cnt === prev) { stable++; if (stable >= 2 && cnt >= 5) return n }
        else { stable = 0; prev = cnt }
        n = n.parentElement
      }
      return null
    }

    function isCovered(btn) {
      for (const c of allCaps()) {
        for (const sel of selectorsOf(c)) { try { if (btn.matches(sel)) return true } catch (_) {} }
      }
      return false
    }

    function genSelector(btn, root) {
      for (const a of ['data-dsh-prompt-entry', 'data-wincu-composer-toggle', 'data-dsh-claude-part']) {
        if (btn.hasAttribute(a)) {
          const v = btn.getAttribute(a)
          const sel = v ? 'button[' + a + '="' + cssEsc(v) + '"]' : 'button[' + a + ']'
          try { if (root.querySelectorAll(sel).length === 1) return sel } catch (_) {}
        }
      }
      for (const cls of btn.classList) {
        if (/^(uV2eYG|lXshSW|bOPqQW|JObwrW|dshAc|dvi-|dsh-pe)/.test(cls)) continue
        const sel = 'button.' + cls
        try { if (root.querySelectorAll(sel).length === 1) return sel } catch (_) {}
      }
      const al = btn.getAttribute('aria-label') || btn.getAttribute('title')
      if (al) return 'button[aria-label="' + cssEsc(al) + '"]'
      return null
    }

    let lastSig = ''
    function scanToolbar() {
      const root = findComposer()
      if (!root) return false
      const btns = [...root.querySelectorAll('button')]
      const sig = btns.map(b => b.getAttribute('aria-label') || b.className).join('|')
      if (sig === lastSig) return false
      lastSig = sig
      let added = 0
      for (const btn of btns) {
        const label = (btn.getAttribute('aria-label') || btn.getAttribute('title') || (btn.textContent || '').trim()).slice(0, 40)
        if (!label || CORE_RE.test(label) || STATUS_RE.test(label) || isCovered(btn)) continue
        const sel = genSelector(btn, root)
        if (!sel) continue
        const id = 'auto_' + simpleHash(label)
        if (autoCaps.some(c => c.id === id)) continue
        autoCaps.push({ id, label, selector: sel })
        added++
      }
      if (added) {
        writeJSON(AUTO_KEY, autoCaps)
        const next = { ...state }
        for (const c of autoCaps) if (typeof next[c.id] !== 'boolean') next[c.id] = true
        commit(next)
      }
      return true
    }

    function addCustom(label, selector) {
      label = String(label || '').trim(); selector = String(selector || '').trim()
      if (!label || !selector) return false
      const id = 'custom_' + simpleHash(label + '|' + selector)
      if (customCaps.some(c => c.id === id)) return false
      customCaps.push({ id, label, selector })
      writeJSON(CUSTOM_KEY, customCaps)
      commit({ ...state, [id]: true })
      return true
    }

    function removeCustom(id) {
      customCaps = customCaps.filter(c => c.id !== id)
      writeJSON(CUSTOM_KEY, customCaps)
      const next = { ...state }; delete next[id]; commit(next)
    }

    // ---- settings panel ----
    const btnStyle = { padding:'6px 12px', borderRadius:8, border:'1px solid currentColor', background:'transparent', cursor:'pointer' }
    const inputStyle = { padding:'5px 8px', borderRadius:6, border:'1px solid currentColor', background:'transparent', color:'inherit', minWidth:0 }
    function trKey(t, key, fallback) { try { const v = t && t(key); return (v && v !== key) ? v : fallback } catch (_) { return fallback } }

    function CapRow({ cap, t, snap }) {
      const label = cap.label || trKey(t, cap.labelKey, cap.id)
      return h('label', { key: cap.id, style:{ display:'flex', alignItems:'center', gap:8, padding:'5px 0', cursor:'pointer' } },
        h('input', { type:'checkbox', checked: !!snap[cap.id], onChange: e => setCap(cap.id, e.target.checked) }),
        h('span', null, label)
      )
    }

    function SettingsPanel(props) {
      const t = props && props.t
      const [snap, setSnap] = useState(getSnapshot())
      const [, force] = useState(0)
      useEffect(() => subscribe(() => setSnap(getSnapshot())), [])
      const refresh = () => { scanToolbar(); force(x => x + 1) }

      const [cLabel, setCLabel] = useState('')
      const [cSel, setCSel] = useState('')
      const doAdd = () => { if (addCustom(cLabel, cSel)) { setCLabel(''); setCSel('') } }

      return h('div', { style:{ display:'flex', flexDirection:'column', gap:2 } },
        h('p', { style:{ margin:'0 0 8px', opacity:0.7, fontSize:13 } }, trKey(t,'hint','取消勾选即可隐藏对应按钮；点「一键精简」让工具栏收进一行。')),
        h('div', { style:{ fontWeight:600, marginTop:6 } }, trKey(t,'grpKnown','已知开关')),
        ...KNOWN_CAPS.map(c => h(CapRow, { cap:c, t, snap })),
        h('div', { style:{ fontWeight:600, marginTop:10 } }, trKey(t,'grpAuto','自动发现')),
        ...(autoCaps.length ? autoCaps.map(c => h(CapRow, { cap:c, t, snap }))
          : [h('p', { style:{ opacity:.6, fontSize:12, margin:'4px 0' } }, trKey(t,'autoEmpty','（打开会话页后自动识别工具栏按钮）'))]),
        h('div', { style:{ fontWeight:600, marginTop:10 } }, trKey(t,'grpCustom','自定义补充')),
        ...customCaps.map(c => h('div', { key:c.id, style:{ display:'flex', alignItems:'center', gap:6 } },
          h(CapRow, { cap:c, t, snap }),
          h('button', { type:'button', onClick:()=>removeCustom(c.id), style:{ ...btnStyle, padding:'2px 6px', fontSize:12 } }, '×')
        )),
        h('div', { style:{ display:'flex', gap:6, marginTop:6, flexWrap:'wrap' } },
          h('input', { value:cLabel, onChange:e=>setCLabel(e.target.value), placeholder:trKey(t,'phLabel','名称'), style:{...inputStyle, flex:'1 1 90px'} }),
          h('input', { value:cSel, onChange:e=>setCSel(e.target.value), placeholder:trKey(t,'phSel','CSS 选择器'), style:{...inputStyle, flex:'2 1 160px'} }),
          h('button', { type:'button', onClick:doAdd, style:btnStyle }, trKey(t,'add','添加'))
        ),
        h('div', { style:{ display:'flex', gap:8, marginTop:12, flexWrap:'wrap' } },
          h('button', { type:'button', onClick:compact, style:btnStyle }, trKey(t,'compact','一键精简')),
          h('button', { type:'button', onClick:showAll, style:btnStyle }, trKey(t,'showAll','全部显示')),
          h('button', { type:'button', onClick:refresh, style:btnStyle }, trKey(t,'rescan','重新扫描'))
        )
      )
    }

    const zh = {
      'cap.accessMode':'访问模式', 'cap.autoContinue':'自动继续', 'cap.prompt':'Prompt 按钮',
      'cap.cuwin':'CUWin', 'cap.designStudio':'设计台', 'cap.aiControl':'AI 控制电脑',
      'cap.voiceInput':'语音输入', 'cap.promptEnhance':'提示词增强',
      'hint':'取消勾选即可隐藏对应按钮；点「一键精简」让工具栏收进一行。',
      'grpKnown':'已知开关', 'grpAuto':'自动发现', 'grpCustom':'自定义补充',
      'autoEmpty':'（打开会话页后自动识别工具栏按钮）',
      'phLabel':'名称', 'phSel':'CSS 选择器', 'add':'添加',
      'compact':'一键精简', 'showAll':'全部显示', 'rescan':'重新扫描',
    }
    const en = {
      'cap.accessMode':'Access mode', 'cap.autoContinue':'Auto continue', 'cap.prompt':'Prompt button',
      'cap.cuwin':'CUWin', 'cap.designStudio':'Design studio', 'cap.aiControl':'AI control',
      'cap.voiceInput':'Voice input', 'cap.promptEnhance':'Prompt enhance',
      'hint':'Uncheck a capability to hide its button; use "Compact" to fit the toolbar in one line.',
      'grpKnown':'Known', 'grpAuto':'Auto-discovered', 'grpCustom':'Custom',
      'autoEmpty':'(Open a chat to auto-detect toolbar buttons)',
      'phLabel':'Label', 'phSel':'CSS selector', 'add':'Add',
      'compact':'Compact', 'showAll':'Show all', 'rescan':'Rescan',
    }

    function apply(ctx) {
      ctx.effect(() => {
        const style = document.createElement('style')
        style.setAttribute('data-dsh-custom-tools', '1')
        style.textContent = buildCss(state)
        document.head.appendChild(style)
        const off = subscribe(() => { style.textContent = buildCss(state) })
        return () => { off(); style.remove() }
      }, 'dsh-custom-tools: css')

      if (typeof MutationObserver !== 'undefined') {
        let timer = null
        const obs = new MutationObserver(() => {
          if (timer) clearTimeout(timer)
          timer = setTimeout(() => scanToolbar(), 300)
        })
        obs.observe(document.documentElement, { childList:true, subtree:true })
        scanToolbar()
        ctx.effect(() => () => obs.disconnect(), 'dsh-custom-tools: observer')
      }

      if (typeof ctx.inject === 'function') {
        ctx.inject(['locale'], lctx => lctx.effect(() => lctx.locale.register(NS, { zh, en }), 'dsh-custom-tools: locale'))
        ctx.inject(['slots'], sctx => sctx.slots.inject('plugins.bundle.config', () =>
          sctx.slots.register({
            name: 'plugins.bundle.config',
            key: 'dsh-custom-tools',
            locale: NS,
            inject: () => ({}),
          }, SettingsPanel)))
      }
    }

    return { inject: [], apply }
  },
})
