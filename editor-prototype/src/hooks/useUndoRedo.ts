import { Command } from '../types/flowchart';

let _stack: Command[] = [];
let _index = -1;
let _canUndo = false;
let _canRedo = false;

function notify() {
  _canUndo = _index >= 0;
  _canRedo = _index < _stack.length - 1;
  window.dispatchEvent(new Event('commands-changed'));
}

export function useUndoRedo() {
  return {
    get commandStack() { return _stack; },
    get canUndo() { return _canUndo; },
    get canRedo() { return _canRedo; },
    execute(cmd: Command) {
      _stack = _stack.slice(0, _index + 1);
      _stack.push(cmd);
      _index++;
      cmd.redo();
      notify();
    },
    undo() {
      if (_index < 0) return;
      _stack[_index].undo();
      _index--;
      notify();
    },
    redo() {
      if (_index >= _stack.length - 1) return;
      _index++;
      _stack[_index].redo();
      notify();
    },
  };
}
