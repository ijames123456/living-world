import type { KeyboardEvent } from 'react'
import { useMessages } from './i18n'
import { TAB_IDS, type TabId } from './inspectorTabs'
import { BUTTON } from './styles'

/**
 * Arrow keys, Home and End move between tabs (WAI-ARIA tabs, automatic activation).
 *
 * @param event - The key press.
 * @param tab - The open tab.
 * @param onTab - The tab change handler.
 */
function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, tab: TabId, onTab: (tab: TabId) => void) {
  const index = TAB_IDS.indexOf(tab)
  let next: number
  switch (event.key) {
    case 'ArrowRight':
      next = (index + 1) % TAB_IDS.length
      break
    case 'ArrowLeft':
      next = (index - 1 + TAB_IDS.length) % TAB_IDS.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = TAB_IDS.length - 1
      break
    default:
      return
  }
  event.preventDefault()
  const id = TAB_IDS[next]
  if (!id) return
  onTab(id)
  event.currentTarget.closest('[role="tablist"]')?.querySelector<HTMLElement>(`#human-tab-${id}`)?.focus()
}

/**
 * The tab buttons of the inspector, with keyboard movement between them.
 *
 * @param props - The open tab and the tab change handler.
 * @returns The tab list.
 */
export function InspectorTabList({ tab, onTab }: Readonly<{ tab: TabId; onTab: (tab: TabId) => void }>) {
  const m = useMessages()
  return (
    <div
      role="tablist"
      aria-label={m.inspector.tabListLabel}
      className="sticky top-0 z-10 -mx-3 mt-3 flex flex-wrap gap-0.5 border-b border-line bg-panel px-3 pb-2 pt-1 wide:mt-0 wide:pt-0"
    >
      {TAB_IDS.map((id) => (
        <button
          type="button"
          role="tab"
          key={id}
          id={`human-tab-${id}`}
          aria-selected={tab === id}
          tabIndex={tab === id ? 0 : -1}
          aria-controls="human-tabpanel"
          onClick={() => onTab(id)}
          onKeyDown={(event) => onTabKeyDown(event, tab, onTab)}
          className={`${BUTTON} flex-auto rounded-md px-1 whitespace-nowrap aria-selected:bg-accent aria-selected:text-accent-ink aria-selected:font-semibold aria-[selected=false]:hover:bg-button-hover`}
        >
          {m.inspector.tab[id]}
        </button>
      ))}
    </div>
  )
}
