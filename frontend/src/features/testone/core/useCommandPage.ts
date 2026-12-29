import { useState } from 'react'
import type { Command } from '@testone/typing'
import { filterCommands } from './filterCommands'

export const PAGE_SIZE = 50

export function useCommandPage(commands: Command[]) {
  const [requested, setPage] = useState(0)
  const [search, updateSearch] = useState('')
  const filtered = filterCommands(commands, search)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const page = Math.min(requested, totalPages - 1)
  const pageCommands = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const setSearch = (query: string) => {
    updateSearch(query)
    setPage(0)
  }
  return { filtered, page, pageCommands, totalPages, search, setSearch, setPage }
}
