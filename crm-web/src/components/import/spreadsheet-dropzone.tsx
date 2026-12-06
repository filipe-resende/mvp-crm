import { useState, type ChangeEvent, type DragEvent } from 'react'
import { SPREADSHEET_EXTENSIONS } from '../../services/lead-import.service'

interface SpreadsheetDropzoneProps {
  file: File | null
  disabled: boolean
  onSelect: (file: File) => void
  onClear: () => void
}

function formatFileSize(bytes: number): string {
  const options = { maximumFractionDigits: 1 }
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('pt-BR', options)} KB`
  return `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', options)} MB`
}

function SpreadsheetDropzone({ file, disabled, onSelect, onClear }: SpreadsheetDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    if (selected) onSelect(selected)
    event.target.value = ''
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (!disabled) setIsDragging(true)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    const dropped = event.dataTransfer.files[0]
    if (!disabled && dropped) onSelect(dropped)
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`p-8 rounded-lg border-2 border-dashed flex flex-col items-center justify-center text-center gap-3 transition-colors duration-150 ease-out ${
        isDragging
          ? 'border-light-primary bg-light-primary/5'
          : 'border-light-outline-variant/70 bg-light-surface-container-low/60'
      }`}
    >
      <span className="w-14 h-14 rounded-full bg-light-primary/10 text-light-primary inline-flex items-center justify-center">
        <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
          {file ? 'description' : 'upload_file'}
        </span>
      </span>

      {file ? (
        <div className="flex flex-col gap-1">
          <p className="font-body text-title-md text-light-on-surface break-all">{file.name}</p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {formatFileSize(file.size)} · pronto para envio
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="font-body text-title-md text-light-on-surface">
            Clique para selecionar a planilha ou arraste aqui
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Formatos recomendados: .xlsx (Excel) ou .csv
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
        <label
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md shadow-sm transition-opacity ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:opacity-90'
          }`}
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            folder_open
          </span>
          <span>{file ? 'Trocar Arquivo' : 'Escolher Arquivo'}</span>
          <input
            type="file"
            accept={SPREADSHEET_EXTENSIONS.join(',')}
            disabled={disabled}
            onChange={handleChange}
            className="sr-only"
          />
        </label>
        {file && (
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low transition-colors disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              close
            </span>
            <span>Remover</span>
          </button>
        )}
      </div>
    </div>
  )
}

export default SpreadsheetDropzone
