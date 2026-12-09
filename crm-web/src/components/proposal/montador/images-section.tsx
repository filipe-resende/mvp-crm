import { useState, type ChangeEvent } from 'react'
import { montadorErrorClass } from '@/components/proposal/proposal-styles'
import { nextKey, type ImageForm } from '@/utils/proposal'

// Seção 4 do modelo: "Imagens Opcionais (Plantas, Fachadas e Renders)". As imagens são reduzidas no navegador
// (lado maior de até 1600 px, JPEG/WEBP) e enviadas à API como data URL junto com a proposta.

const MAX_IMAGES = 6
const MAX_SIDE = 1600
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Imagem inválida.'))
    }
    image.src = url
  })
}

/** Redimensiona e recomprime. PNG continua PNG (plantas com transparência); o resto vira JPEG. */
async function toDataUrl(file: File): Promise<string> {
  const image = await loadImage(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas indisponível.')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82)
}

interface ImagesSectionProps {
  images: ImageForm[]
  onChange: (images: ImageForm[]) => void
}

function ImagesSection({ images, onChange }: ImagesSectionProps) {
  const [error, setError] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)
  const remaining = MAX_IMAGES - images.length

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const valid = files.filter((file) => ACCEPTED.includes(file.type))
    const messages: string[] = []
    if (valid.length < files.length) messages.push('Alguns arquivos foram ignorados: use JPG, PNG ou WEBP.')
    if (valid.length > remaining) messages.push(`Máximo de ${MAX_IMAGES} imagens: só as primeiras foram adicionadas.`)

    setIsReading(true)
    try {
      const added: ImageForm[] = []
      for (const file of valid.slice(0, remaining)) {
        added.push({ key: nextKey('imagem'), fileName: file.name, dataUrl: await toDataUrl(file) })
      }
      onChange([...images, ...added])
    } catch {
      messages.push('Não foi possível ler uma das imagens.')
    } finally {
      setIsReading(false)
      setError(messages.join(' ') || null)
    }
  }

  return (
    <section aria-labelledby="sec4-title" className="p-5 rounded-xl bg-light-surface-container-lowest/85 backdrop-blur-xl border border-light-surface-container-lowest/90 ring-1 ring-light-outline-variant/40 shadow-sm flex flex-col gap-4">
      <div className="flex items-center gap-2.5 pb-3 border-b border-light-outline-variant/40">
        <span className="w-7 h-7 rounded-md bg-light-primary text-light-on-primary font-headline text-label-md font-bold inline-flex items-center justify-center">4</span>
        <h2 id="sec4-title" className="font-headline text-title-lg text-light-on-surface">Imagens Opcionais (Plantas, Fachadas e Renders)</h2>
      </div>

      {images.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {images.map((image) => (
            <li key={image.key} className="relative group rounded-lg overflow-hidden border border-light-outline-variant/60 bg-light-surface-container-low">
              <img src={image.dataUrl} alt={image.fileName} className="w-full h-28 object-cover" />
              <span className="block px-2 py-1 font-body text-label-sm text-light-on-surface-variant truncate" title={image.fileName}>
                {image.fileName}
              </span>
              <button
                type="button"
                aria-label={`Remover ${image.fileName}`}
                onClick={() => onChange(images.filter((item) => item.key !== image.key))}
                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-light-surface-container-lowest/90 text-light-error shadow-sm inline-flex items-center justify-center hover:bg-light-error-container"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">close</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 && (
        <label className="flex-1 min-h-[160px] p-6 rounded-lg border-2 border-dashed border-light-outline-variant/70 bg-light-surface-container-low/60 hover:bg-light-surface-variant/40 cursor-pointer flex flex-col items-center justify-center text-center gap-2 transition-colors">
          <input type="file" multiple accept=".jpg,.jpeg,.png,.webp" className="sr-only" disabled={isReading} onChange={(event) => void handleFiles(event)} />
          <div className="w-11 h-11 rounded-full bg-light-surface-variant text-light-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">{isReading ? 'hourglass_top' : 'add_photo_alternate'}</span>
          </div>
          <span className="font-body text-label-lg text-light-on-surface font-medium">
            {isReading ? 'Preparando imagens...' : 'Clique para selecionar imagens do seu computador'}
          </span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Formatos aceitos: JPG, PNG, WEBP (máximo {MAX_IMAGES} imagens{images.length > 0 ? `, restam ${remaining}` : ''})
          </span>
        </label>
      )}
      {error && <span role="alert" className={montadorErrorClass}>{error}</span>}
    </section>
  )
}

export default ImagesSection
