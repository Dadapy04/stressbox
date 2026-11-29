namespace SB {
  /**
   * Input: mouse + keyboard state, wired to the editor and the loop.
   * Loop controls live here (Space slow-mo, "." single step, P pause);
   * build controls are the editor's keymap.
   */
  export interface InputHooks {
    onSlowMo(on: boolean): void;
    onStep(): void;
    onPauseToggle(): void;
  }
  export class Input {
    private slowMo = false;
    constructor(
      private canvas: HTMLCanvasElement,
      private editor: Editor,
      private hooks: InputHooks,
    ) {
      canvas.addEventListener('mousedown', (e) => {
        e.preventDefault();
        this.editor.mouseDown(e.offsetX, e.offsetY, e.button, e.shiftKey);
      });
      canvas.addEventListener('mousemove', (e) => {
        this.editor.mouseMove(e.offsetX, e.offsetY);
      });
      window.addEventListener('mouseup', (e) => {
        this.editor.mouseUp(e.offsetX, e.offsetY);
      });
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.editor.wheel(e.offsetX, e.offsetY, e.deltaY, e.shiftKey);
      }, { passive: false });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (e.key === ' ') {
          e.preventDefault();
          this.slowMo = !this.slowMo;
          this.hooks.onSlowMo(this.slowMo);
          return;
        }
        if (e.key === '.') { this.hooks.onStep(); return; }
        if (e.key.toLowerCase() === 'p') { this.hooks.onPauseToggle(); return; }
        this.editor.onKey(e);
      });
      const closeBtn = document.getElementById('saveclose');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          const bar = document.getElementById('savebar');
          if (bar) bar.hidden = true;
        });
      }
    }
  }
}
