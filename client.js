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
    const OBSERVED_KEY = 'dsh-custom-tools.observed.v1'
    const KNOWN_KEY = 'dsh-custom-tools.known.v1'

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
      { id: 'freeSearch',    labelKey: 'cap.freeSearch',    selectors: ['button.dshfs-csTrigger', 'button[aria-label^="搜索引擎"]'] },
      { id: 'submit',        labelKey: 'cap.submit',        selectors: ['button[data-dsh-claude-part="composer-primary"]', 'button.uV2eYG_primary'] },
    ]
    const OPTIMIZE_ON = ['accessMode', 'prompt', 'voiceInput', 'promptEnhance', 'submit']

    // Core actions and status displays are never switchable.
    const CORE_RE = /添加文件|选择模型|停止生成|发送消息|^发送$|生成中/
    const STATUS_RE = /轮|步|tok|缓存|上下文|任务|已用/
    // Non-capability chrome that must never become an auto-discovered toggle.
    const IGNORE_RE = /Bot|执行|管理中心|收起为一行|搜索设置|草稿|历史|会话/

    function readJSON(key, fallback) {
      try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback } catch (_) { return fallback }
    }
    function writeJSON(key, val) { try { localStorage.setItem(key, JSON.stringify(val)) } catch (_) {} }
    function cssEsc(s) { return String(s).replace(/"/g, '\\"') }
    function simpleHash(s) { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36) }

    let customCaps = readJSON(CUSTOM_KEY, [])   // [{id,label,selector}]
    let autoCaps = readJSON(AUTO_KEY, [])       // [{id,label,selector}]
    let observedKnown = readJSON(OBSERVED_KEY, null) // last known-cap ids seen in the composer
    const knownCfg = readJSON(KNOWN_KEY, { removed: [], added: [] })
    if (!Array.isArray(knownCfg.removed)) knownCfg.removed = []
    if (!Array.isArray(knownCfg.added)) knownCfg.added = []

    function knownCaps() {
      const out = []
      for (const c of KNOWN_CAPS) if (!knownCfg.removed.includes(c.id)) out.push(c)
      for (const c of knownCfg.added) if (!out.some(x => x.id === c.id)) out.push(c)
      return out
    }

    function allCaps() {
      const out = [], seen = new Set()
      for (const c of knownCaps()) { out.push(c); seen.add(c.id) }
      for (const c of customCaps) { if (!seen.has(c.id)) { out.push(c); seen.add(c.id) } }
      for (const c of autoCaps) { if (!seen.has(c.id)) { out.push(c); seen.add(c.id) } }
      return out
    }

    function readState() {
      const s = {}
      for (const c of allCaps()) s[c.id] = true
      const stored = readJSON(STORAGE_KEY, {})
      const valid = new Set(allCaps().map(c => c.id))
      for (const k in stored) if (valid.has(k) && typeof stored[k] === 'boolean') s[k] = stored[k]
      return s
    }

    let state = readState()
    const listeners = new Set()
    let cascadeMsg = ''

    function notify() { for (const fn of listeners) fn() }
    function commit(next) { state = next; writeJSON(STORAGE_KEY, state); notify() }
    function selectorsOf(c) { return c.selectors || (c.selector ? [c.selector] : []) }

    function setCap(id, visible) { commit({ ...state, [id]: !!visible }) }
    function showAll() { const n = {}; for (const c of allCaps()) n[c.id] = true; commit(n) }
    function optimize() { const n = {}; for (const c of allCaps()) n[c.id] = OPTIMIZE_ON.includes(c.id); commit(n) }
    function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
    function getSnapshot() { return state }
    function getCascadeMsg() { return cascadeMsg }

    function buildCss(s) {
      const rules = []
      for (const c of allCaps()) {
        if (!s[c.id]) for (const sel of selectorsOf(c)) rules.push(sel + ' { display: none !important; }')
      }
      return rules.join(' ')
    }

    // ---- dynamic toolbar scan ----
    function findComposer() {
      // Anchor on the composer's primary (send/stop) button and the add-file button;
      // their smallest common ancestor is the toolbar row itself (.uV2eYG_row),
      // excluding the outer Bot DB bar and the status strip.
      const primary = document.querySelector('button[data-dsh-claude-part="composer-primary"], button.uV2eYG_primary')
      if (!primary) return null
      const add = document.querySelector('button.uV2eYG_add')
      if (!add) return primary.parentElement
      let n = primary
      for (let i = 0; i < 12 && n; i++) {
        if (n.contains(add)) return n
        n = n.parentElement
      }
      return null
    }

    // Only show known switches whose button actually exists in the current build.
    // The composer is unmounted while the plugins page is open, so remember the
    // last observed set instead of falling back to all hard-coded entries.
    function presentCaps() {
      const root = findComposer()
      if (root) return knownCaps().filter(c => selectorsOf(c).some(sel => {
        try { return !!root.querySelector(sel) } catch (_) { return false }
      }))
      const ids = observedKnown || knownCaps().map(c => c.id)
      return knownCaps().filter(c => ids.includes(c.id))
    }

    function removedSelectors() {
      const out = []
      for (const item of knownCfg.removed) {
        if (typeof item === 'string') {
          const c = KNOWN_CAPS.find(x => x.id === item)
          if (c) out.push(...selectorsOf(c))
        } else if (item && Array.isArray(item.selectors)) {
          out.push(...item.selectors)
        }
      }
      return out
    }

    function isRemovedSelector(btn) {
      for (const sel of removedSelectors()) { try { if (btn.matches(sel)) return true } catch (_) {} }
      return false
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
    let lastKnownSig = ''
    function scanToolbar(force) {
      const root = findComposer()
      if (!root) return { added: 0, removed: 0 }
      const btns = [...root.querySelectorAll('button')]
      const sig = btns.map(b => b.getAttribute('aria-label') || b.className).join('|')
      const knownSig = presentCaps().map(c => c.id).join(',')
      const knownChanged = knownSig !== lastKnownSig
      if (!force && sig === lastSig && !knownChanged) return { added: 0, removed: 0 }
      lastSig = sig
      lastKnownSig = knownSig
      const seen = presentCaps().map(c => c.id)
      if (JSON.stringify(seen) !== JSON.stringify(observedKnown)) {
        observedKnown = seen
        writeJSON(OBSERVED_KEY, observedKnown)
      }
      let added = 0
      for (const btn of btns) {
        const label = (btn.getAttribute('aria-label') || btn.getAttribute('title') || (btn.textContent || '').trim()).slice(0, 40)
        if (!label || CORE_RE.test(label) || STATUS_RE.test(label) || IGNORE_RE.test(label) || isCovered(btn) || isRemovedSelector(btn)) continue
        const r = btn.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const sel = genSelector(btn, root)
        if (!sel) continue
        const id = 'auto_' + simpleHash(label)
        if (autoCaps.some(c => c.id === id)) continue
        autoCaps.push({ id, label, selector: sel })
        added++
      }
      // Prune auto-discovered entries whose button no longer exists in the toolbar.
      const live = new Set(autoCaps.filter(c => {
        try { return !!root.querySelector(c.selector) } catch (_) { return true }
      }).map(c => c.id))
      const kept = autoCaps.filter(c => live.has(c.id))
      const removed = autoCaps.length - kept.length
      autoCaps = kept
      if (added || removed) {
        writeJSON(AUTO_KEY, autoCaps)
        const next = { ...state }
        for (const c of autoCaps) if (typeof next[c.id] !== 'boolean') next[c.id] = true
        for (const k of Object.keys(next)) if (k.startsWith('auto_') && !live.has(k)) delete next[k]
        commit(next)
      }
      return { added, removed }
    }

    function clearAutoCaps() {
      autoCaps = []
      writeJSON(AUTO_KEY, autoCaps)
      const next = { ...state }
      for (const k of Object.keys(next)) if (k.startsWith('auto_')) delete next[k]
      commit(next)
    }

    // Explicit "Rescan" releases deleted known switches into auto-discovered so
    // an accidental delete can be recovered; automatic scans never do this.
    function releaseRemoved() {
      if (!knownCfg.removed.length) return 0
      let released = 0
      for (const entry of knownCfg.removed) {
        const id = typeof entry === 'string' ? entry : entry && entry.id
        const sel = typeof entry === 'string'
          ? (KNOWN_CAPS.find(c => c.id === id)?.selectors || [])[0]
          : (entry && entry.selectors && entry.selectors[0])
        const label = (typeof entry === 'string' ? zh['cap.' + id] : entry && entry.label) || id
        if (!id || !sel || autoCaps.some(c => c.id === id)) continue
        autoCaps.push({ id, label, selector: sel })
        if (typeof state[id] !== 'boolean') state[id] = true
        released++
      }
      writeJSON(AUTO_KEY, autoCaps)
      knownCfg.removed = []
      writeJSON(KNOWN_KEY, knownCfg)
      writeJSON(STORAGE_KEY, state)
      return released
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

    // Move an auto-discovered capability into the known list (keeps its visibility).
    function promoteAuto(id) {
      const c = autoCaps.find(x => x.id === id)
      if (!c) return false
      autoCaps = autoCaps.filter(x => x.id !== id)
      writeJSON(AUTO_KEY, autoCaps)
      knownCfg.added = knownCfg.added.filter(x => x.id !== id)
      knownCfg.added.push({ id: c.id, label: c.label, selector: c.selector })
      knownCfg.removed = knownCfg.removed.filter(x => (typeof x === 'string' ? x : x && x.id) !== id)
      writeJSON(KNOWN_KEY, knownCfg)
      if (observedKnown && !observedKnown.includes(id)) {
        observedKnown = [...observedKnown, id]
        writeJSON(OBSERVED_KEY, observedKnown)
      }
      notify()
      return true
    }

    function removeKnown(id) {
      const builtIn = KNOWN_CAPS.some(c => c.id === id)
      const cap = builtIn ? KNOWN_CAPS.find(c => c.id === id) : knownCfg.added.find(c => c.id === id)
      if (!builtIn) {
        knownCfg.added = knownCfg.added.filter(c => c.id !== id)
      }
      if (cap) {
        const entry = { id, label: cap.label || zh['cap.' + id] || id, selectors: selectorsOf(cap) }
        knownCfg.removed = knownCfg.removed.filter(x => (typeof x === 'string' ? x : x && x.id) !== id)
        knownCfg.removed.push(entry)
      }
      writeJSON(KNOWN_KEY, knownCfg)
      if (observedKnown && observedKnown.includes(id)) {
        observedKnown = observedKnown.filter(x => x !== id)
        writeJSON(OBSERVED_KEY, observedKnown)
      }
      const next = { ...state }; delete next[id]; commit(next)
    }

    // ---- plugin uninstall -> cascade delete its capability switches ----
    // A plugin's toolbar button can become a switch (known/auto/custom). When the
    // plugin is uninstalled, remove those switches so they never linger or reappear.
    const PLUGIN_CAP_MAP = [
      { match: /voice-input|语音输入/i,          caps: ['voiceInput'] },
      { match: /prompt-enhance|提示词增强/i,     caps: ['promptEnhance'] },
      { match: /design-studio|设计工作台/i,      caps: ['designStudio'] },
      { match: /computer-use-win|AI 控制电脑/i,  caps: ['aiControl'] },
      { match: /dsh-cua|cua/i,                   caps: ['cuwin'] },
      { match: /dsh-free-search|搜索引擎/i,      caps: ['freeSearch'] },
    ]
    const ALL_KEYS = [STORAGE_KEY, CUSTOM_KEY, AUTO_KEY, OBSERVED_KEY, KNOWN_KEY]
    const tok = s => String(s || '').toLowerCase().replace(/^@/, '')

    function capMatchesPlugin(cap, title, pkg) {
      const hay = tok(title) + ' ' + tok(pkg)
      if (PLUGIN_CAP_MAP.some(m => m.match.test(hay) && m.caps.includes(cap.id))) return true
      if (KNOWN_CAPS.some(c => c.id === cap.id)) return false
      const tokens = [...new Set(
        (tok(pkg).match(/[a-z0-9-]{4,}/g) || [])
          .concat(tok(title).match(/[a-z0-9\u4e00-\u9fa5]{3,}/g) || [])
      )]
      const hayCap = tok(cap.label || cap.labelKey || cap.id) + ' ' + selectorsOf(cap).join(' ').toLowerCase()
      return tokens.some(tk => !/^(dsh|plugin|local|tools?)$/.test(tk) && hayCap.includes(tk))
    }

    function deleteCapsForPlugin(title, pkg) {
      const hay = tok(title) + ' ' + tok(pkg)
      if (/dsh-custom-tools|工具栏能力开关/.test(hay)) {
        for (const k of ALL_KEYS) { try { localStorage.removeItem(k) } catch (_) {} }
        customCaps = []; autoCaps = []; observedKnown = null
        knownCfg.removed = []; knownCfg.added = []
        state = {}; cascadeMsg = ''
        notify()
        return 0
      }
      const extra = knownCfg.removed.map(e => typeof e === 'string'
        ? (KNOWN_CAPS.find(c => c.id === e) || { id: e }) : { id: e && e.id, selectors: e && e.selectors, label: e && e.label })
      const ids = new Set()
      for (const c of allCaps().concat(extra)) if (capMatchesPlugin(c, title, pkg)) ids.add(c.id)
      for (const m of PLUGIN_CAP_MAP) if (m.match.test(hay)) for (const id of m.caps) ids.add(id)
      if (!ids.size) return 0
      customCaps = customCaps.filter(c => !ids.has(c.id))
      autoCaps = autoCaps.filter(c => !ids.has(c.id))
      knownCfg.added = knownCfg.added.filter(c => !ids.has(c.id))
      knownCfg.removed = knownCfg.removed.filter(e => !ids.has(typeof e === 'string' ? e : e && e.id))
      if (observedKnown) observedKnown = observedKnown.filter(id => !ids.has(id))
      const next = { ...state }; for (const id of ids) delete next[id]
      const names = allCaps().filter(c => ids.has(c.id)).map(c => c.label || zh['cap.' + c.id] || c.id)
      writeJSON(CUSTOM_KEY, customCaps)
      writeJSON(AUTO_KEY, autoCaps)
      writeJSON(KNOWN_KEY, knownCfg)
      writeJSON(OBSERVED_KEY, observedKnown)
      cascadeMsg = '已随插件「' + (title || pkg) + '」同步删除 ' + ids.size + ' 个功能开关' + (names.length ? '：' + names.join('、') : '')
      commit(next)
      return ids.size
    }

    function detailPluginInfo() {
      const d = document.querySelector('div.X_2TxG_detail')
      if (!d) return null
      const lines = d.innerText.split('\n').map(s => s.trim()).filter(Boolean)
      const i = lines.indexOf('卸载')
      if (i < 0) return null
      return { title: lines[i + 1] || '', pkg: lines[i + 3] || '' }
    }

    function onUninstallClick(e) {
      const btn = e.target && e.target.closest && e.target.closest('button[aria-label^="卸载 "]')
      if (!btn) return
      const info = detailPluginInfo() || { title: btn.getAttribute('aria-label').slice(3).trim(), pkg: '' }
      setTimeout(() => deleteCapsForPlugin(info.title, info.pkg), 500)
    }

    let pluginTitles = null
    function readPluginTitles() {
      const cards = document.querySelector('ul.X_2TxG_cards')
      if (!cards) return null
      return [...cards.querySelectorAll('button[aria-label^="查看 "]')].map(b => b.getAttribute('aria-label').slice(3).trim())
    }
    function checkPluginList() {
      const now = readPluginTitles()
      if (!now) { pluginTitles = null; return }
      if (pluginTitles) {
        for (const gone of pluginTitles) if (!now.includes(gone)) deleteCapsForPlugin(gone, '')
      }
      pluginTitles = now
    }

    // ---- settings panel ----
    const btnStyle = { padding:'6px 12px', borderRadius:8, border:'1px solid currentColor', background:'transparent', cursor:'pointer' }
    const inputStyle = { padding:'5px 8px', borderRadius:6, border:'1px solid currentColor', background:'transparent', color:'inherit', minWidth:0 }
    function trKey(t, key, fallback) { try { const v = t && t(key); return (v && v !== key) ? v : fallback } catch (_) { return fallback } }
    function fmt(s, vars) { return String(s).replace(/\{(\w+)\}/g, (_, k) => vars[k]) }

    function CapRow({ cap, t, snap, onDelete, deleteTitle }) {
      const label = cap.label || trKey(t, cap.labelKey, cap.id)
      return h('div', { key: cap.id, style:{ display:'flex', alignItems:'center', gap:6 } },
        h('label', { style:{ display:'flex', alignItems:'center', gap:8, padding:'5px 0', cursor:'pointer', flex:1 } },
          h('input', { type:'checkbox', checked: !!snap[cap.id], onChange: e => setCap(cap.id, e.target.checked) }),
          h('span', null, label)
        ),
        onDelete ? h('button', { type:'button', title:deleteTitle || '×', onClick:onDelete,
          style:{ ...btnStyle, padding:'1px 6px', fontSize:12 } }, '×') : null
      )
    }

    function SettingsPanel(props) {
      const t = props && props.t
      const [snap, setSnap] = useState(getSnapshot())
      const [, force] = useState(0)
      const [scanMsg, setScanMsg] = useState('')
      useEffect(() => subscribe(() => setSnap(getSnapshot())), [])
      const present = presentCaps()
      const refresh = () => {
        releaseRemoved()
        const r = scanToolbar(true)
        setScanMsg(fmt(trKey(t, 'scanResult', '扫描完成：新增 {added} 项，清理 {removed} 项'), r))
        force(x => x + 1)
      }
        const clearAuto = () => {
          clearAutoCaps()
          setScanMsg(trKey(t, 'autoCleared', '已清空自动发现'))
          force(x => x + 1)
        }
        const toKnown = id => {
          if (promoteAuto(id)) {
            setScanMsg(trKey(t, 'toKnownDone', '已添至已知开关'))
            force(x => x + 1)
          }
        }
        const deleteKnown = id => {
          removeKnown(id)
          setScanMsg(trKey(t, 'removedHint', '已删除；点「重新扫描」可将其移入自动发现'))
          force(x => x + 1)
        }

      const [cLabel, setCLabel] = useState('')
      const [cSel, setCSel] = useState('')
      const doAdd = () => { if (addCustom(cLabel, cSel)) { setCLabel(''); setCSel('') } }

      return h('div', { style:{ display:'flex', flexDirection:'column', gap:2 } },
        h('p', { style:{ margin:'0 0 8px', opacity:0.7, fontSize:13 } }, trKey(t,'hint','取消勾选即可隐藏对应按钮；点「一键优化」仅保留常用 5 项。')),
        h('div', { style:{ fontWeight:600, marginTop:6 } }, trKey(t,'grpKnown','已知开关')),
        ...present.map(c => h(CapRow, { cap:c, t, snap,
          onDelete: () => deleteKnown(c.id), deleteTitle: trKey(t, 'remove', '删除')
        })),
        h('div', { style:{ fontWeight:600, marginTop:10 } }, trKey(t,'grpAuto','自动发现')),
        ...(autoCaps.length ? autoCaps.map(c => h('div', { key:c.id, style:{ display:'flex', alignItems:'center', gap:6 } },
          h(CapRow, { cap:c, t, snap }),
          h('button', { type:'button', onClick:() => toKnown(c.id), style:{ ...btnStyle, padding:'2px 6px', fontSize:12 } },
            trKey(t,'toKnown','添至已知'))
        ))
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
        h('div', { style:{ display:'flex', gap:8, marginTop:12, flexWrap:'wrap', alignItems:'center' } },
          h('button', { type:'button', onClick:optimize, style:btnStyle }, trKey(t,'optimize','一键优化')),
          h('button', { type:'button', onClick:showAll, style:btnStyle }, trKey(t,'showAll','全部显示')),
          h('button', { type:'button', onClick:refresh, style:btnStyle }, trKey(t,'rescan','重新扫描')),
          autoCaps.length ? h('button', { type:'button', onClick:clearAuto, style:btnStyle }, trKey(t,'clearAuto','清空自动发现')) : null
        ),
        (cascadeMsg || scanMsg) ? h('p', { style:{ margin:'6px 0 0', fontSize:12, opacity:.75 } }, cascadeMsg || scanMsg) : null
      )
    }

    const zh = {
      'cap.accessMode':'访问模式', 'cap.autoContinue':'自动继续', 'cap.prompt':'Prompt 按钮',
      'cap.cuwin':'CUWin', 'cap.designStudio':'设计台', 'cap.aiControl':'AI 控制电脑',
      'cap.voiceInput':'语音输入', 'cap.promptEnhance':'提示词增强',
      'cap.freeSearch':'搜索引擎',
      'cap.submit':'发送/提交',
      'hint':'取消勾选即可隐藏对应按钮；点「一键优化」仅保留常用 5 项。',
      'grpKnown':'已知开关', 'grpAuto':'自动发现', 'grpCustom':'自定义补充',
      'autoEmpty':'（打开会话页后自动识别工具栏按钮）',
      'phLabel':'名称', 'phSel':'CSS 选择器', 'add':'添加',
      'optimize':'一键优化', 'showAll':'全部显示', 'rescan':'重新扫描',
      'clearAuto':'清空自动发现', 'autoCleared':'已清空自动发现',
      'scanResult':'扫描完成：新增 {added} 项，清理 {removed} 项',
      'toKnown':'添至已知', 'toKnownDone':'已添至已知开关', 'remove':'删除',
      'removedHint':'已删除；点「重新扫描」可将其移入自动发现',
    }
    const en = {
      'cap.accessMode':'Access mode', 'cap.autoContinue':'Auto continue', 'cap.prompt':'Prompt button',
      'cap.cuwin':'CUWin', 'cap.designStudio':'Design studio', 'cap.aiControl':'AI control',
      'cap.voiceInput':'Voice input', 'cap.promptEnhance':'Prompt enhance',
      'cap.freeSearch':'Search engine',
      'cap.submit':'Send / submit',
      'hint':'Uncheck a capability to hide its button; "Optimize" keeps only 5 essentials.',
      'grpKnown':'Known', 'grpAuto':'Auto-discovered', 'grpCustom':'Custom',
      'autoEmpty':'(Open a chat to auto-detect toolbar buttons)',
      'phLabel':'Label', 'phSel':'CSS selector', 'add':'Add',
      'optimize':'Optimize', 'showAll':'Show all', 'rescan':'Rescan',
      'clearAuto':'Clear auto-discovered', 'autoCleared':'Auto-discovered cleared',
      'scanResult':'Scan done: {added} added, {removed} removed',
      'toKnown':'Add to known', 'toKnownDone':'Added to known switches', 'remove':'Remove',
      'removedHint':'Removed; click "Rescan" to move it back to auto-discovered',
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
          timer = setTimeout(() => { scanToolbar(); checkPluginList() }, 300)
        })
        obs.observe(document.documentElement, { childList:true, subtree:true })
        scanToolbar()
        ctx.effect(() => () => obs.disconnect(), 'dsh-custom-tools: observer')
        document.addEventListener('click', onUninstallClick, true)
        ctx.effect(() => () => document.removeEventListener('click', onUninstallClick, true), 'dsh-custom-tools: uninstall')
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
