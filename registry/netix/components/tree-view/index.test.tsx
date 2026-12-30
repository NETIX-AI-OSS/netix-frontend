import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { TreeView, type TreeViewItem } from '.'

const items: TreeViewItem[] = [
  { id: '1', label: 'Root', children: [{ id: '1-1', label: 'Child' }] },
  { id: '2', label: 'Leaf' },
]

describe('TreeView', () => {
  it('renders custom or default empty copy', () => {
    const { rerender } = render(<TreeView items={[]} emptyText="Nothing" />)
    expect(screen.getByText('Nothing')).toBeInTheDocument()

    rerender(<TreeView items={[]} />)
    expect(screen.getByText('No data')).toBeInTheDocument()
  })

  it('expands everything by default and collapses on toggle', async () => {
    const user = userEvent.setup({ delay: null })
    const onItemToggle = vi.fn()
    render(<TreeView items={items} onItemToggle={onItemToggle} />)
    expect(screen.getByText('Child')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Collapse Root' }))
    expect(onItemToggle).toHaveBeenCalledWith(items[0], false)
    expect(screen.queryByText('Child')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand Root' }))
    expect(onItemToggle).toHaveBeenLastCalledWith(items[0], true)
  })

  it('starts collapsed when defaultExpandAll is off and prunes stale expanded ids', async () => {
    const user = userEvent.setup({ delay: null })
    const { rerender } = render(<TreeView items={items} defaultExpandAll={false} />)
    expect(screen.queryByText('Child')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Expand Root' }))
    expect(screen.getByText('Child')).toBeInTheDocument()

    // Reloading with the same node keeps it expanded; dropping it prunes its id even if it returns.
    rerender(<TreeView items={[...items]} defaultExpandAll={false} />)
    expect(screen.getByText('Child')).toBeInTheDocument()

    rerender(
      <TreeView
        items={[{ id: '9', label: 'Other', hasChildren: true }]}
        defaultExpandAll={false}
      />,
    )
    rerender(<TreeView items={items} defaultExpandAll={false} />)
    expect(screen.queryByText('Child')).not.toBeInTheDocument()
  })

  it('selects an item and marks it', async () => {
    const user = userEvent.setup({ delay: null })
    const onItemSelect = vi.fn()
    render(<TreeView items={items} selectedId="2" onItemSelect={onItemSelect} />)
    await user.click(screen.getByRole('button', { name: 'Leaf' }))
    expect(onItemSelect).toHaveBeenCalledWith(items[1])
    expect(screen.getAllByRole('treeitem')[2]).toHaveAttribute('aria-selected', 'true')
  })

  it.each([
    [
      'loading',
      {
        items: [{ id: '1', label: 'Root', hasChildren: true }],
        loadingItemIds: ['1'],
        labels: { loadingChildren: 'Fetching…' },
      },
      'Fetching…',
      true,
    ],
    [
      'loaded empty',
      {
        items: [{ id: '1', label: 'Root', hasChildren: true, childrenLoaded: true }],
        labels: { noChildNodes: 'Empty branch' },
      },
      'Empty branch',
      true,
    ],
    [
      'unloaded',
      { items: [{ id: '1', label: 'Root', hasChildren: true, childrenLoaded: false }] },
      'No child nodes',
      false,
    ],
  ])('renders lazy-load state for %s nodes', (_label, props, copy, visible) => {
    render(<TreeView {...props} />)
    if (visible) expect(screen.getByText(copy)).toBeInTheDocument()
    else expect(screen.queryByText(copy)).not.toBeInTheDocument()
  })
})
