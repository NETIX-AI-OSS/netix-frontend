import type { Column } from '@tanstack/react-table'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { DataTableFeatures } from '.'
import type { ColumnFilterMeta, FilterContext, FilterValues } from './column-filter'
import { ColumnFilter } from './column-filter'

function renderFilter(
  filter?: ColumnFilterMeta,
  filters?: FilterValues,
  extra?: Partial<FilterContext>,
  sorted: false | 'asc' | 'desc' = false,
) {
  const toggleSorting = vi.fn()
  const column = {
    columnDef: { meta: { filter } },
    getIsSorted: () => sorted,
    toggleSorting,
  } as unknown as Column<DataTableFeatures, Record<string, unknown>>
  const results: (FilterValues | undefined)[] = []
  const updateFilters: FilterContext['updateFilters'] = (updater) => {
    results.push(typeof updater === 'function' ? updater(filters) : updater)
  }
  const filtering = { filters, updateFilters, ...extra } as FilterContext
  const view = render(<ColumnFilter column={column} filtering={filtering} />)
  return { ...view, toggleSorting, results }
}

const openPopover = async (container: HTMLElement, user = userEvent.setup({ delay: null })) => {
  await user.click(container.querySelector('[data-slot="popover-trigger"]') as Element)
}

describe('ColumnFilter', () => {
  it('applies a typed value, submits on Enter, and closes the popover', async () => {
    const user = userEvent.setup({ delay: null })
    const { container, results } = renderFilter({ key: 'name' }, { page: '1' })

    await openPopover(container, user)
    await user.type(await screen.findByPlaceholderText('Search'), 'pump{Enter}')

    await waitFor(() => expect(results).toEqual([{ page: '1', name: 'pump' }]))
    await waitFor(() => expect(screen.queryByPlaceholderText('Search')).not.toBeInTheDocument())
  })

  it.each(['search', 'reset', 'sort'] as const)(
    'calls onError, drops no filters, and re-enables controls when %s transformer rejects',
    async (action) => {
      const user = userEvent.setup({ delay: null })
      const transformer = vi.fn().mockRejectedValue(new Error('boom'))
      const onError = vi.fn()
      const { container, results } = renderFilter(
        { key: 'name', sort: 'name', transformer },
        { name: 'x' },
        { onError },
      )

      if (action === 'sort') {
        await user.click(screen.getByTestId('column-filter-sort'))
        await waitFor(() => expect(onError).toHaveBeenCalled())
        await openPopover(container, user)
      } else {
        await openPopover(container, user)
        await user.click(
          screen.getByRole('button', { name: action === 'search' ? 'Search' : 'Reset' }),
        )
        await waitFor(() => expect(onError).toHaveBeenCalled())
      }

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Search' })).toBeEnabled()
        expect(screen.getByRole('button', { name: 'Reset' })).toBeEnabled()
      })
      expect(results).toEqual([])
    },
  )

  it('drops its own key and transformer-derived keys on reset, tolerating empty filters', async () => {
    const user = userEvent.setup({ delay: null })
    const transformer = vi.fn().mockResolvedValue({ name__icontains: undefined })
    const { container, results } = renderFilter(
      { key: 'name', transformer },
      { name: 'pump', name__icontains: 'pump', other: 'keep' },
    )

    await openPopover(container, user)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(results).toEqual([{ other: 'keep' }]))

    const empty = renderFilter({ key: 'name', transformer: vi.fn().mockResolvedValue({}) })
    await openPopover(empty.container, user)
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(empty.results).toEqual([{}]))
  })

  it('renders only the controls declared by key and sort', () => {
    const sortOnly = renderFilter({ key: '', sort: 'name' }, {})
    expect(sortOnly.container.querySelector('[data-slot="popover-trigger"]')).toBeNull()
    expect(screen.getByTestId('column-filter-sort')).toBeInTheDocument()

    sortOnly.unmount()
    renderFilter({ key: 'name' }, {})
    expect(screen.queryByTestId('column-filter-sort')).not.toBeInTheDocument()
  })

  it('mirrors ascending/descending ordering onto the column and ignores unrelated fields', () => {
    expect(
      renderFilter({ key: 'name', sort: 'name' }, { ordering: '-name' }).toggleSorting,
    ).toHaveBeenCalledWith(true, false)
    expect(
      renderFilter({ key: 'name', sort: 'name' }, { ordering: 'name' }).toggleSorting,
    ).toHaveBeenCalledWith(false, false)
    expect(
      renderFilter({ key: 'name', sort: 'name' }, { ordering: 'other' }).toggleSorting,
    ).not.toHaveBeenCalled()
  })

  it('toggles between ascending and descending ordering when the sort glyph is clicked', async () => {
    const user = userEvent.setup({ delay: null })
    const asc = renderFilter({ key: 'name', sort: 'name' }, {}, undefined, false)
    await user.click(screen.getByTestId('column-filter-sort'))
    expect(asc.toggleSorting).toHaveBeenCalledWith(false)
    await waitFor(() => expect(asc.results).toEqual([{ ordering: 'name' }]))

    asc.unmount()
    const desc = renderFilter({ key: 'name', sort: 'name' }, {}, undefined, 'asc')
    await user.click(screen.getByTestId('column-filter-sort'))
    expect(desc.toggleSorting).toHaveBeenCalledWith(true)
    await waitFor(() => expect(desc.results).toEqual([{ ordering: '-name' }]))
  })

  it('drives a static option list in both multiple and single-select modes', async () => {
    const user = userEvent.setup({ delay: null })
    const options = [
      { label: 'Open', value: 'open' },
      { label: 'Closed', value: 'closed' },
    ]
    const multi = renderFilter(
      { key: 'status', options, multiple: true },
      { status: 'open' },
      { translateOptionLabel: (label) => label.toUpperCase() },
    )
    await openPopover(multi.container, user)
    expect(await screen.findByText('OPEN')).toBeInTheDocument()
    await user.click(screen.getByText('CLOSED'))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(multi.results).toEqual([{ status: 'open,closed' }]))

    multi.unmount()
    const single = renderFilter({ key: 'status', options }, { status: 'open' })
    await openPopover(single.container, user)
    await user.click(await screen.findByText('Closed'))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(single.results).toEqual([{ status: 'closed' }]))

    single.unmount()
    const deselect = renderFilter({ key: 'status', options }, { status: 'open' })
    await openPopover(deselect.container, user)
    await user.click(await screen.findByText('Open'))
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => expect(deselect.results).toEqual([{ status: '' }]))
  })

  it('queries remote options through the injected list hook and hydrates pre-selected ids', async () => {
    const user = userEvent.setup({ delay: null })
    const useList = vi.fn().mockReturnValue({ data: ['raw'], isLoading: true })
    const useOptions = vi.fn().mockReturnValue([])
    const { container, unmount } = renderFilter(
      { key: 'asset', useList, useOptions },
      { asset: '42' },
      { listParams: { organization: 7 }, queryOptionKey: 'swr', debounceMs: 0 },
    )

    await openPopover(container, user)
    expect(useList).toHaveBeenCalledWith(
      { organization: 7, search: '', id: '42' },
      { swr: { enabled: true } },
    )
    await user.type(await screen.findByRole('searchbox'), 'pu')
    await waitFor(() =>
      expect(useList).toHaveBeenLastCalledWith(
        { organization: 7, search: 'pu', id: undefined },
        { swr: { enabled: true } },
      ),
    )
    expect(useOptions).toHaveBeenCalledWith(['raw'])
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0)

    unmount()
    const settled = vi.fn().mockReturnValue({ data: undefined, isLoading: false })
    const empty = renderFilter(
      { key: 'asset', useList: settled, useOptions: vi.fn().mockReturnValue([]) },
      {},
      { labels: { noDataFound: 'Nada' } },
    )
    await openPopover(empty.container, user)
    expect(await screen.findByText('Nada')).toBeInTheDocument()
    expect(settled).toHaveBeenCalledWith(
      { search: '', id: undefined },
      { query: { enabled: false } },
    )
  })
})
