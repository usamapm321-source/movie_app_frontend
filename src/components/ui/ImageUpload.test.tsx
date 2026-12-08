import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MAX_IMAGE_BYTES, validateImageFile } from '@/lib/upload'
import { ImageUpload } from './ImageUpload'

describe('validateImageFile', () => {
  it('accepts valid image MIME types within size limit', () => {
    const file = new File([new Uint8Array(1024)], 'poster.webp', { type: 'image/webp' })
    expect(validateImageFile(file)).toBeNull()
  })

  it('rejects unsupported file types', () => {
    const file = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })
    expect(validateImageFile(file)).toMatch(/JPEG, PNG, WebP or GIF/i)
  })

  it('rejects empty files and files over 10 MB', () => {
    const empty = new File([], 'empty.jpg', { type: 'image/jpeg' })
    expect(validateImageFile(empty)).toMatch(/empty/i)

    const big = new File([new Uint8Array(10)], 'huge.png', { type: 'image/png' })
    Object.defineProperty(big, 'size', { value: MAX_IMAGE_BYTES + 1 })
    expect(validateImageFile(big)).toMatch(/10 MB/i)
  })
})

describe('ImageUpload', () => {
  it('shows a validation error and does not upload invalid files', () => {
    const onUpload = vi.fn().mockResolvedValue(undefined)
    render(<ImageUpload label="Poster" aspect="poster" src="" onUpload={onUpload} />)

    const input = screen.getByLabelText('Upload Poster') as HTMLInputElement
    const invalid = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [invalid] } })

    expect(screen.getByRole('alert')).toHaveTextContent(/JPEG, PNG, WebP or GIF/i)
    expect(onUpload).not.toHaveBeenCalled()
  })

  it('calls onUpload for valid files', () => {
    const onUpload = vi.fn().mockResolvedValue(undefined)
    render(<ImageUpload label="Poster" aspect="poster" src="" onUpload={onUpload} />)

    const input = screen.getByLabelText('Upload Poster') as HTMLInputElement
    const valid = new File([new Uint8Array(512)], 'poster.jpg', { type: 'image/jpeg' })
    fireEvent.change(input, { target: { files: [valid] } })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(onUpload.mock.calls[0][0]).toBe(valid)
  })
})
