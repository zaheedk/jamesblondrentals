import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCorners, pointerWithin, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Minus, Plus, RotateCcw, Move, ArrowUp, ArrowDown, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { defaultDashboardLayout, moveDashboardPanel, loadDashboardLayout, saveDashboardLayout, type DashboardLayoutState } from '@/lib/dashboard-layout';

const dashboardCollision: CollisionDetection = args => {
  const candidates = { ...args, droppableContainers: args.droppableContainers.filter(item => item.id !== args.active.id) };
  if (!args.pointerCoordinates) return closestCorners(candidates);
  const hits = pointerWithin(candidates);
  const panels = hits.filter(hit => !String(hit.id).startsWith('column-'));
  return panels.length ? panels : hits;
};

type LayoutContextValue = { layout: DashboardLayoutState; toggle: (id: string) => void; move: (id: string, column: number, index: number) => void };
const LayoutContext = createContext<LayoutContextValue | null>(null);
function IconControl({ label, children }: { label: string; children: ReactNode }) {
  return <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent>{label}</TooltipContent></Tooltip>;
}
export function DashboardPanel({ title, icon: Icon, children, className = '', action }: { title: string; icon: LucideIcon; children: ReactNode; className?: string; action?: ReactNode }) {
  const context = useContext(LayoutContext);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: title });
  if (!context) return null;
  const collapsed = context.layout.collapsed.includes(title);
  const column = context.layout.columns.findIndex(items => items.includes(title));
  const index = context.layout.columns[column]?.indexOf(title) ?? 0;
  return <section ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`management-dashboard-panel ${className} ${isDragging ? 'management-panel-dragging' : ''}`} aria-label={title}>
    <header className="management-dashboard-panel-header">
      <div className="management-panel-title management-panel-grip" {...listeners}><IconControl label={`Drag ${title}`}><Button ref={setActivatorNodeRef} variant="ghost" size="icon" className="management-panel-icon management-panel-grip" aria-label={`Drag ${title}`} {...attributes}><GripVertical className="h-3.5 w-3.5" /></Button></IconControl><Icon className="h-4 w-4 shrink-0" /><h2>{title}</h2></div>
      <div className="management-panel-controls">
        <DropdownMenu><IconControl label={`Move ${title}`}><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="management-panel-icon" aria-label={`Move ${title}`}><Move className="h-3 w-3" /></Button></DropdownMenuTrigger></IconControl><DropdownMenuContent align="end">
          <DropdownMenuItem disabled={index === 0} onSelect={() => context.move(title, column, index - 1)}><ArrowUp className="mr-2 h-4 w-4" />Move up</DropdownMenuItem>
          <DropdownMenuItem disabled={index === context.layout.columns[column].length - 1} onSelect={() => context.move(title, column, index + 1)}><ArrowDown className="mr-2 h-4 w-4" />Move down</DropdownMenuItem>
          {context.layout.columns.map((_, target) => <DropdownMenuItem key={target} disabled={column === target} onSelect={() => context.move(title, target, context.layout.columns[target].length)}>Column {target + 1}</DropdownMenuItem>)}
        </DropdownMenuContent></DropdownMenu>
        <IconControl label={`${collapsed ? 'Expand' : 'Minimise'} ${title}`}><Button variant="ghost" size="icon" className="management-panel-icon" aria-label={`${collapsed ? 'Expand' : 'Minimise'} ${title}`} aria-expanded={!collapsed} onClick={() => context.toggle(title)}>{collapsed ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}</Button></IconControl>
      </div>
    </header>
    {!collapsed && <div className="management-dashboard-panel-body">{action && <div className="management-panel-action">{action}</div>}{children}</div>}
  </section>;
}
function Column({ index, ids, panels }: { index: number; ids: string[]; panels: Record<string, ReactNode> }) {
  const { setNodeRef, isOver } = useDroppable({ id: `column-${index}` });
  return <div ref={setNodeRef} aria-label={`Dashboard column ${index + 1}`} className={`management-dashboard-column ${isOver ? 'management-column-target' : ''}`}><SortableContext items={ids} strategy={verticalListSortingStrategy}>{ids.map(id => <div key={id}>{panels[id]}</div>)}</SortableContext></div>;
}
export default function DashboardLayout({ userId, panels }: { userId: string; panels: Record<string, ReactNode> }) {
  const [layout, setLayout] = useState<DashboardLayoutState>(() => loadDashboardLayout(userId));
  const [saved, setSaved] = useState(true);
  useEffect(() => { setSaved(saveDashboardLayout(userId, layout)); }, [layout, userId]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const move = (id: string, column: number, index: number) => setLayout(current => moveDashboardPanel(current, id, column, index));
  const drop = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const column = String(over.id).startsWith('column-') ? Number(String(over.id).split('-')[1]) : layout.columns.findIndex(items => items.includes(String(over.id)));
    if (column < 0) return;
    const index = layout.columns[column].indexOf(String(over.id));
    move(String(active.id), column, index < 0 ? layout.columns[column].length : index);
  };
  return <TooltipProvider><LayoutContext.Provider value={{ layout, move, toggle: id => setLayout(current => ({ ...current, collapsed: current.collapsed.includes(id) ? current.collapsed.filter(item => item !== id) : [...current.collapsed, id] })) }}>
    <div className="flex flex-wrap items-center justify-end gap-3 mb-3"><span role="status" className={`text-xs ${saved ? 'text-muted-foreground' : 'text-destructive'}`}>{saved ? 'Layout saved on this browser' : 'Layout could not be saved on this browser'}</span><Button variant="outline" size="sm" onClick={() => setLayout(defaultDashboardLayout())}><RotateCcw className="mr-2 h-3.5 w-3.5" />Reset layout</Button></div>
    <DndContext sensors={sensors} collisionDetection={dashboardCollision} onDragEnd={drop}><div className="management-dashboard-grid">{layout.columns.map((ids, index) => <Column key={index} index={index} ids={ids.filter(id=>panels[id] != null)} panels={panels} />)}</div></DndContext>
  </LayoutContext.Provider></TooltipProvider>;
}