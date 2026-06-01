import { FullGraph } from '../../types';
import { topologicalSort } from '../../retriever/graphTraversal';

interface D3Node {
  id: string;
  label: string;
  dir: string;
  exportCount: number;
}

interface D3Link {
  source: string;
  target: string;
}

export function generateD3Html(
  graph: FullGraph,
  options?: { fullGraph?: boolean },
): string {
  const allNodes = graph.dependency.nodes;
  const sorted = topologicalSort(graph);

  let nodeIds = sorted;
  const trimmed = !options?.fullGraph && nodeIds.length > 50;
  if (trimmed) nodeIds = nodeIds.slice(0, 50);

  const nodeSet = new Set(nodeIds);

  const nodes: D3Node[] = nodeIds.map(id => {
    const node = allNodes.find(n => n.id === id);
    return {
      id,
      label: id.split('/').pop() ?? id,
      dir: id.includes('/') ? id.split('/')[0] : '(root)',
      exportCount: node ? 0 : 0, // export count not tracked in graph nodes; placeholder
    };
  });

  const links: D3Link[] = graph.dependency.edges
    .filter(e => nodeSet.has(e.from) && nodeSet.has(e.to))
    .map(e => ({ source: e.from, target: e.to }));

  const dataJson = JSON.stringify({ nodes, links });
  const trimNote = trimmed
    ? `<div id="trim-note">Showing 50 of ${allNodes.length} nodes — run with --full-graph to see all</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Dependency Graph</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #1a1a2e; color: #e0e0e0; font-family: monospace; overflow: hidden; }
  svg { width: 100vw; height: 100vh; display: block; }
  .node circle { stroke: #fff; stroke-width: 1.5px; cursor: grab; }
  .node circle:active { cursor: grabbing; }
  .node text { font-size: 11px; fill: #e0e0e0; pointer-events: none; text-anchor: middle; dominant-baseline: central; }
  .link { stroke: #4a4a6a; stroke-opacity: 0.6; stroke-width: 1.5px; marker-end: url(#arrow); }
  #tooltip {
    position: fixed; background: rgba(0,0,0,0.85); color: #e0e0e0;
    padding: 6px 10px; border-radius: 4px; font-size: 12px;
    pointer-events: none; display: none; border: 1px solid #555;
    max-width: 300px; word-break: break-all;
  }
  #trim-note {
    position: fixed; bottom: 12px; right: 16px;
    background: rgba(0,0,0,0.7); color: #aaa;
    padding: 4px 8px; border-radius: 4px; font-size: 11px;
  }
</style>
</head>
<body>
<div id="tooltip"></div>
${trimNote}
<svg id="graph">
  <defs>
    <marker id="arrow" viewBox="0 -5 10 10" refX="18" refY="0"
            markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,-5L10,0L0,5" fill="#4a4a6a" />
    </marker>
  </defs>
  <g id="zoom-layer"></g>
</svg>
<script src="https://d3js.org/d3.v7.min.js"></script>
<script>
const DATA = ${dataJson};

const COLORS = d3.schemeTableau10;
const dirs = [...new Set(DATA.nodes.map(n => n.dir))].sort();
const colorOf = d => COLORS[dirs.indexOf(d) % COLORS.length];

const svg = d3.select('#graph');
const layer = d3.select('#zoom-layer');
const tooltip = document.getElementById('tooltip');

svg.call(d3.zoom().scaleExtent([0.1, 5]).on('zoom', e => {
  layer.attr('transform', e.transform);
}));

const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
const sim = d3.forceSimulation(DATA.nodes)
  .force('link', d3.forceLink(DATA.links).id(d => d.id).distance(90))
  .force('charge', d3.forceManyBody().strength(-220))
  // forceX/forceY apply a gentle per-node spring toward the centre. Unlike
  // forceCenter (which only re-centres the centroid and lets disconnected
  // clusters drift apart forever), this contains every component so clusters
  // stay put and return to the middle after a node is dragged.
  .force('x', d3.forceX(cx).strength(0.06))
  .force('y', d3.forceY(cy).strength(0.06))
  .force('collision', d3.forceCollide(20));

const link = layer.append('g')
  .selectAll('line')
  .data(DATA.links)
  .join('line')
  .attr('class', 'link');

const node = layer.append('g')
  .selectAll('g')
  .data(DATA.nodes)
  .join('g')
  .attr('class', 'node')
  .call(d3.drag()
    .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
    .on('drag',  (e, d) => { d.fx = e.x; d.fy = e.y; })
    // Keep the node pinned where you dropped it (fx/fy stay set) so it doesn't
    // snap back. Cool the simulation immediately so other nodes settle quickly
    // rather than flying for 10-30 s while alpha decays naturally.
    // Double-click a node to unpin it and let the layout reclaim it.
    .on('end',   (e, d) => { if (!e.active) { sim.alphaTarget(0); sim.alpha(0.1); } }))

node.on('dblclick', (e, d) => { d.fx = null; d.fy = null; sim.alphaTarget(0.1).restart(); });

node.append('circle')
  .attr('r', 12)
  .attr('fill', d => colorOf(d.dir));

node.append('text')
  .text(d => d.label.length > 14 ? d.label.slice(0, 13) + '…' : d.label)
  .attr('dy', 22);

node.on('mouseover', (e, d) => {
  tooltip.style.display = 'block';
  tooltip.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = d.id;
  tooltip.appendChild(strong);
  tooltip.appendChild(document.createTextNode(' — dir: ' + d.dir));
}).on('mousemove', e => {
  tooltip.style.left = (e.clientX + 12) + 'px';
  tooltip.style.top = (e.clientY - 28) + 'px';
}).on('mouseout', () => { tooltip.style.display = 'none'; });

sim.on('tick', () => {
  link
    .attr('x1', d => d.source.x).attr('y1', d => d.source.y)
    .attr('x2', d => d.target.x).attr('y2', d => d.target.y);
  node.attr('transform', d => \`translate(\${d.x},\${d.y})\`);
});
</script>
</body>
</html>`;
}
