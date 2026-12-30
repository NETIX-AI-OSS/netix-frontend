import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Star } from 'lucide-react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FancyCombobox } from '.'

const options = [
  { label: 'Alpha', value: 'a', icon: Star },
  { label: 'Beta', value: 'b' },
  { label: 'Gamma', value: 'c' },
]

// jsdom has no IntersectionObserver; the sentinel test installs one that reports "visible".
function installObserver(intersecting: boolean) {
  const disconnect = vi.fn()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.cb([{ isIntersecting: intersecting }])
      }
      disconnect = disconnect
    },
  )
  return disconnect
}

afterEach(() => vi.unstubAllGlobals())

describe('FancyCombobox', () => {
  it('shows the placeholder and disables itself with no options and no remote search', () => {
    render(<FancyCombobox options={[]} onValueChange={vi.fn()} />)
    expect(screen.getByText('NA')).toBeInTheDocument()
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('renders the single-select value, falling back to the NA label', () => {
    const { rerender } = render(
      <FancyCombobox options={options} value={['a']} onValueChange={vi.fn()} />,
    )
    expect(screen.getByText('Alpha')).toBeInTheDocument()

    rerender(<FancyCombobox options={options} value={['zz']} onValueChange={vi.fn()} />)
    expect(screen.getByText('NA')).toBeInTheDocument()
  })

  it('renders badges up to maxCount, falls back to raw value for unknown ids, and shows overflow', () => {
    render(
      <FancyCombobox options={options} multiple value={['a', 'zz', 'c']} onValueChange={vi.fn()} />,
    )
    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.getByText('zz')).toBeInTheDocument()
    expect(screen.getByText('+ 1')).toBeInTheDocument()
  })

  it('toggles a badge off and clears everything without opening the popover', async () => {
    const user = userEvent.setup({ delay: null })
    const onValueChange = vi.fn()
    const { container } = render(
      <FancyCombobox options={options} multiple value={['a', 'b']} onValueChange={onValueChange} />,
    )
    const icons = container.querySelectorAll('.lucide-x')
    await user.click(icons[0] as Element)
    expect(onValueChange).toHaveBeenCalledWith(['b'])
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    await user.click(icons[icons.length - 1] as Element)
    expect(onValueChange).toHaveBeenLastCalledWith([])
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('selects one option and closes in single mode', async () => {
    const user = userEvent.setup({ delay: null })
    const onValueChange = vi.fn()
    render(<FancyCombobox options={options} onValueChange={onValueChange} />)
    await user.click(screen.getByRole('button'))
    await user.click(await screen.findByText('Beta'))
    expect(onValueChange).toHaveBeenCalledWith(['b'])
    await waitFor(() => expect(screen.queryByText('Gamma')).not.toBeInTheDocument())
  })

  it('accumulates values and offers select-all in multiple mode', async () => {
    const user = userEvent.setup({ delay: null })
    const onValueChange = vi.fn()
    render(<FancyCombobox options={options} multiple value={['a']} onValueChange={onValueChange} />)
    await user.click(screen.getByRole('button'))
    await user.click(await screen.findByText('Gamma'))
    expect(onValueChange).toHaveBeenCalledWith(['a', 'c'])

    await user.click(screen.getByText('Select all'))
    expect(onValueChange).toHaveBeenLastCalledWith(['a', 'b', 'c'])
  })

  it('select-all clears when everything is already selected', async () => {
    const user = userEvent.setup({ delay: null })
    const onValueChange = vi.fn()
    render(
      <FancyCombobox
        options={options}
        multiple
        value={['a', 'b', 'c']}
        onValueChange={onValueChange}
      />,
    )
    await user.click(screen.getAllByRole('button')[0] as Element)
    await user.click(await screen.findByText('Select all'))
    expect(onValueChange).toHaveBeenCalledWith([])
  })

  it('pops the last value on backspace only when search is empty, and keeps popover open on Enter', async () => {
    const user = userEvent.setup({ delay: null })
    const onValueChange = vi.fn()
    render(
      <FancyCombobox
        options={options}
        multiple
        value={['a', 'b']}
        onSearchValueChange={vi.fn()}
        onValueChange={onValueChange}
      />,
    )
    await user.click(screen.getAllByRole('button')[0] as Element)
    const search = await screen.findByRole('searchbox')
    await user.type(search, 'x{Backspace}')
    expect(onValueChange).not.toHaveBeenCalled()
    await user.type(search, '{Backspace}')
    expect(onValueChange).toHaveBeenCalledWith(['a'])
    await user.type(search, '{Enter}')
    expect(screen.getByRole('searchbox')).toBeInTheDocument()
  })

  it('closes on Escape and stops scroll gestures from bubbling out of the popover', async () => {
    const user = userEvent.setup({ delay: null })
    const onWheel = vi.fn()
    const onTouchMove = vi.fn()
    render(
      <div onWheel={onWheel} onTouchMove={onTouchMove}>
        <FancyCombobox options={options} onValueChange={vi.fn()} />
      </div>,
    )
    await user.click(screen.getByRole('button'))
    const list = await screen.findByRole('listbox')
    fireEvent.wheel(list)
    fireEvent.touchMove(list)
    expect(onWheel).not.toHaveBeenCalled()
    expect(onTouchMove).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
  })

  it('shows the type-to-search copy when searching is remote', async () => {
    const user = userEvent.setup({ delay: null })
    render(<FancyCombobox options={[]} onSearchValueChange={vi.fn()} onValueChange={vi.fn()} />)
    await user.click(screen.getByRole('button'))
    expect(await screen.findByText('Type to search')).toBeInTheDocument()
  })

  it('calls onLoadMore once the sentinel is visible', async () => {
    const user = userEvent.setup({ delay: null })
    installObserver(true)
    const onLoadMore = vi.fn()
    render(
      <FancyCombobox
        options={options}
        hasNextPage
        onLoadMore={onLoadMore}
        onValueChange={vi.fn()}
        loading
      />,
    )
    await user.click(screen.getByRole('button'))
    expect(await screen.findByText('Load more')).toBeInTheDocument()
    await waitFor(() => expect(onLoadMore).toHaveBeenCalled())
  })

  it('holds off while a page is already in flight even when sentinel is visible', async () => {
    const user = userEvent.setup({ delay: null })
    installObserver(true)
    const onLoadMore = vi.fn()
    render(
      <FancyCombobox
        options={options}
        hasNextPage
        isFetchingNextPage
        onLoadMore={onLoadMore}
        onValueChange={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button'))
    expect(await screen.findByText('Loading...')).toBeInTheDocument()
    expect(onLoadMore).not.toHaveBeenCalled()
  })
})
