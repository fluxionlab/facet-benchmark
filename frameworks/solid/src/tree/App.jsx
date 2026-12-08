import { createProjection, createStore, For } from 'solid-js';
import { buildTree, forEachFile, forEachFolder } from '../../../../shared/data.js';
import { TreeContext } from './context.js';
import TreeNode from './TreeNode.jsx';

export default function App() {
  const [tree, setTree] = createStore({ roots: buildTree() }); // reactive tree data
  // UI state shared with every node through context.
  const [ui, setUi] = createStore({ unit: 'KB', selectedId: null, expanded: {} });
  const selected = createProjection((s) => {
    const id = ui.selectedId;
    if (s._prev != null && s._prev !== id) delete s[s._prev];
    if (id != null) s[id] = true;
    s._prev = id;
  }, {});
  const context = {
    ui,
    selected,
    toggle: (id) =>
      setUi((s) => {
        s.expanded[id] = !s.expanded[id];
      }),
    select: (id) =>
      setUi((s) => {
        s.selectedId = id;
      }),
  };

  const setAll = (value) =>
    setUi((s) => {
      forEachFolder(tree.roots, (folder) => {
        s.expanded[folder.id] = value;
      });
    });
  const sync = () =>
    setTree((s) => {
      let i = 0;
      forEachFile(s.roots, (file) => {
        if (i++ % 10 === 0) file.size += 1000;
      });
    });
  const toggleUnit = () =>
    setUi((s) => {
      s.unit = s.unit === 'KB' ? 'MB' : 'KB';
    });

  return (
    <TreeContext value={context}>
      <div class="app">
        <div class="toolbar">
          <button id="expand-all" type="button" onClick={() => setAll(true)}>Expand all</button>
          <button id="collapse-all" type="button" onClick={() => setAll(false)}>Collapse all</button>
          <button id="unit" type="button" onClick={toggleUnit}>Units: {ui.unit}</button>
          <button id="sync" type="button" onClick={sync}>Sync sizes</button>
        </div>
        <ul class="tree">
          <For each={tree.roots}>{(node) => <TreeNode node={node} />}</For>
        </ul>
      </div>
    </TreeContext>
  );
}
