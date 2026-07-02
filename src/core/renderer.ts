import type { Settings } from './settings';

/**
 * Renders the secondary subtitle line as an overlay anchored to the player.
 * Everything lives inside a shadow root so the streaming site's CSS can't touch
 * it and ours can't leak out. We deliberately leave the platform's own native
 * subtitle in place (that's the primary line) and only draw the extra language
 * above it.
 */
export class Overlay {
  private host: HTMLElement;
  private root: ShadowRoot;
  private line: HTMLElement;
  private styleEl: HTMLStyleElement;

  constructor() {
    this.host = document.createElement('div');
    this.host.id = 'multi-subtitle-overlay';
    this.host.style.cssText =
      'position:absolute;inset:0;pointer-events:none;z-index:2147483000;';
    this.root = this.host.attachShadow({ mode: 'open' });

    this.styleEl = document.createElement('style');
    this.line = document.createElement('div');
    this.line.className = 'ms-line';
    this.root.append(this.styleEl, this.line);
    this.applyStyle(undefined);
  }

  /** Attach the overlay to the player container (positioned relative). */
  mount(container: HTMLElement): void {
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    if (this.host.parentElement !== container) container.appendChild(this.host);
  }

  applyStyle(s: Settings | undefined): void {
    const fontSize = s?.fontSize ?? 22;
    const color = s?.color ?? '#ffe479';
    const offset = s?.offset ?? 90;
    const bg = (s?.background ?? true)
      ? 'background:rgba(0,0,0,.6);padding:.1em .4em;border-radius:4px;'
      : 'text-shadow:0 0 4px #000,0 2px 4px #000;';
    this.styleEl.textContent = `
      .ms-line {
        position:absolute;
        left:50%;
        bottom:${offset}px;
        transform:translateX(-50%);
        max-width:88%;
        text-align:center;
        font-size:${fontSize}px;
        line-height:1.3;
        font-family:'Netflix Sans',Roboto,'Segoe UI',system-ui,sans-serif;
        font-weight:500;
        color:${color};
        white-space:pre-line;
        ${bg}
        display:none;
      }`;
  }

  setText(text: string): void {
    if (text) {
      this.line.textContent = text;
      this.line.style.display = 'inline-block';
    } else {
      this.line.style.display = 'none';
    }
  }

  destroy(): void {
    this.setText('');
    this.host.remove();
  }
}
