// On phones every filter lives in one sheet. This says whether it is open and which section to show first.
export type FilterSection = 'when' | 'where' | 'what' | 'price' | 'more'

export function useFilterSheet() {
  const open = useState('filter-sheet-open', () => false)
  const section = useState<FilterSection>('filter-sheet-section', () => 'when')
  return {
    open, section,
    show: (at: FilterSection = 'when') => { section.value = at; open.value = true },
    hide: () => { open.value = false },
  }
}
