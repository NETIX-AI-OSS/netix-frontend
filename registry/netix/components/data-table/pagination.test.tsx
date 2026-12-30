import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { getPageItems, PaginationControls } from './pagination'

const makeProps = (overrides: Partial<Parameters<typeof PaginationControls>[0]> = {}) => ({
  currentPage: 2,
  pageSize: 10,
  total: 95,
  onPageChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  ...overrides,
})

describe('PaginationControls', () => {
  it('shows a readable range, active page and page-size control', () => {
    render(<PaginationControls {...makeProps()} />)
    expect(screen.getByText('Showing 11-20 of 95')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByText('Rows per page')).toBeInTheDocument()
  })

  it('calls page handlers for first, previous, number, next and last', async () => {
    const user = userEvent.setup({ delay: null })
    const onPageChange = vi.fn()
    render(<PaginationControls {...makeProps({ onPageChange })} />)
    await user.click(screen.getByRole('button', { name: 'Go to first page' }))
    await user.click(screen.getByRole('button', { name: 'Go to previous page' }))
    await user.click(screen.getByRole('button', { name: 'Go to page 3' }))
    await user.click(screen.getByRole('button', { name: 'Go to next page' }))
    await user.click(screen.getByRole('button', { name: 'Go to last page' }))
    expect(onPageChange).toHaveBeenNthCalledWith(1, 1)
    expect(onPageChange).toHaveBeenNthCalledWith(2, 1)
    expect(onPageChange).toHaveBeenNthCalledWith(3, 3)
    expect(onPageChange).toHaveBeenNthCalledWith(4, 3)
    expect(onPageChange).toHaveBeenNthCalledWith(5, 10)
  })

  it('disables navigation at the boundaries', () => {
    const { rerender } = render(<PaginationControls {...makeProps({ currentPage: 1 })} />)
    expect(screen.getByRole('button', { name: 'Go to first page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Go to previous page' })).toBeDisabled()

    rerender(<PaginationControls {...makeProps({ currentPage: 10 })} />)
    expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Go to last page' })).toBeDisabled()
    rerender(<PaginationControls {...makeProps({ currentPage: 1, total: 0 })} />)
    expect(screen.getByText('No results')).toBeInTheDocument()
  })

  it('supports custom labels and page sizes', async () => {
    const user = userEvent.setup({ delay: null })
    const onPageSizeChange = vi.fn()
    render(
      <PaginationControls
        {...makeProps({
          pageSizeOptions: [5, 25],
          onPageSizeChange,
          labels: { rowsPerPage: 'Items per page', showingResults: '{start}-{end}/{total}' },
        })}
      />,
    )
    expect(screen.getByText('11-20/95')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: 'Items per page' }))
    await user.click(await screen.findByRole('option', { name: '25' }))
    expect(onPageSizeChange).toHaveBeenCalledWith(25)
  })

  it('localizes visible numbers and accepts a translated navigation label', () => {
    const format = new Intl.NumberFormat('ar-AE-u-nu-arab').format
    render(
      <PaginationControls
        {...makeProps({
          total: 1250,
          locale: 'ar-AE-u-nu-arab',
          labels: {
            navigation: 'التنقل بين الصفحات',
            page: (page) => `الصفحة ${format(page)}`,
            showingResults: '{start}–{end} من {total}',
          },
        })}
      />,
    )
    expect(screen.getByRole('navigation', { name: 'التنقل بين الصفحات' })).toBeVisible()
    expect(screen.getByText(`${format(11)}–${format(20)} من ${format(1250)}`)).toBeVisible()
    expect(screen.getByRole('button', { name: 'الصفحة ٢' })).toHaveTextContent('٢')
  })

  it('hides the page-size picker when a single option is offered', () => {
    const { rerender } = render(<PaginationControls {...makeProps({ pageSizeOptions: [10] })} />)
    expect(screen.getByText('Rows per page').parentElement).not.toBeVisible()

    rerender(<PaginationControls {...makeProps({ pageSizeOptions: [10, 25] })} />)
    expect(screen.getByText('Rows per page').parentElement).toBeVisible()
  })

  it('can hide the total summary and supports pageCount without total', () => {
    const { rerender } = render(<PaginationControls {...makeProps({ showTotal: false })} />)
    expect(screen.queryByText('Showing 11-20 of 95')).not.toBeInTheDocument()

    rerender(
      <PaginationControls
        currentPage={2}
        pageSize={10}
        pageCount={5}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Page 2 of 5')).toBeInTheDocument()
  })

  it('renders leading content beside the result summary', () => {
    render(<PaginationControls {...makeProps({ leadingContent: <button>Clear</button> })} />)
    expect(screen.getByText('Showing 11-20 of 95').parentElement).toContainElement(
      screen.getByRole('button', { name: 'Clear' }),
    )
  })

  it('keeps cursor pagination controlled when neither a total nor page count exists', async () => {
    const user = userEvent.setup({ delay: null })
    const onPageChange = vi.fn()
    render(
      <PaginationControls
        currentPage={4}
        pageSize={25}
        hasNextPage={false}
        onPageChange={onPageChange}
        onPageSizeChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Go to page 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Go to previous page' }))
    expect(onPageChange).toHaveBeenCalledWith(3)
  })
})

describe('getPageItems', () => {
  it.each<[number, number, ReturnType<typeof getPageItems>]>([
    [1, 0, []],
    [2, 5, [1, 2, 3, 4, 5]],
    [2, 20, [1, 2, 3, 'end-ellipsis', 20]],
    [8, 20, [1, 'start-ellipsis', 7, 8, 9, 'end-ellipsis', 20]],
    [19, 20, [1, 'start-ellipsis', 18, 19, 20]],
  ])('builds items for page %i of %i', (page, count, expected) => {
    expect(getPageItems(page, count)).toEqual(expected)
  })
})
