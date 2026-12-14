// CSS của panel. Dùng currentColor + color-mix để tự khớp giao diện sáng/tối của app, chỉ riêng ba màu cảnh báo là cố định.
export const css = /* css */ `
.gu { --gu-ok: #3fb950; --gu-warn: #d9a21b; --gu-crit: #f0524f; --gu-new: #4aa3ff;
  --gu-line: color-mix(in srgb, currentColor 14%, transparent);
  --gu-soft: color-mix(in srgb, currentColor 7%, transparent);
  --gu-mute: color-mix(in srgb, currentColor 58%, transparent);
  height: 100%; overflow: auto; padding: 14px 16px 24px; box-sizing: border-box; font-size: 13px; line-height: 1.45; }
.gu * { box-sizing: border-box; }
.gu-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.gu-title { font-weight: 600; font-size: 14px; }
.gu-sub { color: var(--gu-mute); font-size: 12px; }
.gu-spacer { flex: 1; }
.gu-btn { border: 1px solid var(--gu-line); background: transparent; color: inherit; border-radius: 6px; padding: 3px 9px; font: inherit; font-size: 12px; cursor: pointer; }
.gu-btn:hover { background: var(--gu-soft); }
.gu-btn[disabled] { opacity: .55; cursor: default; }
.gu-card { border: 1px solid var(--gu-line); border-radius: 10px; margin-bottom: 14px; overflow: hidden; }
.gu-meter { padding: 11px 13px; border-top: 1px solid var(--gu-line); }
.gu-meter:first-child { border-top: 0; }
.gu-meter-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.gu-meter-label { font-weight: 600; }
.gu-reset { margin-left: auto; color: var(--gu-mute); font-size: 12px; font-variant-numeric: tabular-nums; }
.gu-track { height: 7px; border-radius: 99px; background: var(--gu-soft); margin-top: 8px; overflow: hidden; }
.gu-fill { height: 100%; border-radius: 99px; background: var(--gu-ok); transition: width .35s ease; }
[data-sev="warn"] .gu-fill { background: var(--gu-warn); }
[data-sev="critical"] .gu-fill { background: var(--gu-crit); }
.gu-pct { font-variant-numeric: tabular-nums; font-weight: 600; padding: 0 6px; border-radius: 5px; border: 1px solid currentColor; color: var(--gu-ok); font-size: 12px; }
[data-sev="warn"] .gu-pct { color: var(--gu-warn); }
[data-sev="critical"] .gu-pct { color: var(--gu-crit); }
.gu-note { padding: 10px 13px; color: var(--gu-mute); }
.gu-err { color: var(--gu-crit); }
.gu-h { display: flex; align-items: center; gap: 8px; margin: 18px 0 8px; }
.gu-h b { font-size: 13px; }
.gu-seg { display: inline-flex; border: 1px solid var(--gu-line); border-radius: 7px; overflow: hidden; }
.gu-seg button { border: 0; background: transparent; color: inherit; font: inherit; font-size: 12px; padding: 3px 9px; cursor: pointer; }
.gu-seg button[aria-pressed="true"] { background: var(--gu-soft); font-weight: 600; }
.gu-model { padding: 9px 13px; border-top: 1px solid var(--gu-line); }
.gu-model:first-child { border-top: 0; }
.gu-model-top { display: flex; align-items: baseline; gap: 8px; }
.gu-model-name { font-weight: 600; }
.gu-model-limit { margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap; }
.gu-model-meta { color: var(--gu-mute); font-size: 12px; margin-top: 2px; font-variant-numeric: tabular-nums; }
.gu-tags { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 5px; }
.gu-tag { font-size: 11px; padding: 0 6px; border-radius: 99px; border: 1px solid var(--gu-line); color: var(--gu-mute); }
.gu-tag-new { color: var(--gu-new); border-color: var(--gu-new); font-weight: 600; }
.gu-tag-peak { color: var(--gu-warn); border-color: var(--gu-warn); }
.gu-tag-warn { color: var(--gu-crit); border-color: var(--gu-crit); }
.gu-foot { color: var(--gu-mute); font-size: 11.5px; margin-top: 10px; }
`
