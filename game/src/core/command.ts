namespace SB {
  /** One undoable action: a pair of closures that apply and revert it. */
  export interface Command { label: string; doIt(): void; undoIt(): void; }

  /** Undo/redo stack, capped at 200 entries (oldest dropped). */
  export class CommandStack {
    private undoStack: Command[] = [];
    private redoStack: Command[] = [];
    readonly max = 200;
    execute(cmd: Command): void {
      cmd.doIt();
      this.undoStack.push(cmd);
      if (this.undoStack.length > this.max) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    undo(): boolean {
      const cmd = this.undoStack.pop();
      if (!cmd) return false;
      cmd.undoIt();
      this.redoStack.push(cmd);
      return true;
    }
    redo(): boolean {
      const cmd = this.redoStack.pop();
      if (!cmd) return false;
      cmd.doIt();
      this.undoStack.push(cmd);
      return true;
    }
    get canUndo(): boolean { return this.undoStack.length > 0; }
    get canRedo(): boolean { return this.redoStack.length > 0; }
    get depth(): number { return this.undoStack.length; }
    clear(): void { this.undoStack.length = 0; this.redoStack.length = 0; }
  }
}
