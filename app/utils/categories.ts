// Display side of the category tree; the tree itself is defined once in core/categories.ts.
import { CATEGORIES, CATEGORY_BY_ID } from '../../core/categories.ts'
import type { Category } from '../../core/categories.ts'

export const CATEGORY_LIST = CATEGORIES
export const categoryOf = (id: string): Category => CATEGORY_BY_ID.get(id) ?? CATEGORY_BY_ID.get('diger')!
