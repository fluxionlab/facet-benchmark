import { createMemo, For, Show, useContext } from 'solid-js';
import { formatSize, totalSize } from '../../../../shared/data.js';
import { TreeContext } from './context.js';

export default function TreeNode(props) {
  const { ui, selected, toggle, select } = useContext(TreeContext);
  const size = createMemo(() => totalSize(props.node));
  const isFolder = () => props.node.children != null;
  return (
    <li>
      <div class={['node', { folder: isFolder(), selected: !!selected[props.node.id] }]}>
        <Show when={isFolder()} fallback={<span class="toggle" />}>
          <button class="toggle" type="button" onClick={() => toggle(props.node.id)}>
            {ui.expanded[props.node.id] ? '▾' : '▸'}
          </button>
        </Show>
        <button class="name" type="button" onClick={() => select(props.node.id)}>{props.node.name}</button>
        <span class="size">{formatSize(size(), ui.unit)}</span>
      </div>
      <Show when={isFolder() && ui.expanded[props.node.id]}>
        <ul class="tree">
          <For each={props.node.children}>{(child) => <TreeNode node={child} />}</For>
        </ul>
      </Show>
    </li>
  );
}
