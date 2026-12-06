import { useCallback } from 'react'
import { Upload, FileText, Shield, Mail, Phone } from 'lucide-react'
import { DEVELOPER_INFO } from './ContactModal'

interface DropZoneProps {
  onOpenFile: (file: File) => void
  isLoading: boolean
}

export default function DropZone({ onOpenFile, isLoading }: DropZoneProps) {
  const handleClick = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.pdf,application/pdf'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (file) onOpenFile(file)
    }
    input.click()
  }, [onOpenFile])

  return (
    <div className="h-full flex flex-col items-center justify-center bg-surface-950 p-8 gap-6 overflow-y-auto">
      <div
        className="flex flex-col items-center gap-6 max-w-md w-full text-center cursor-pointer
                   border-2 border-dashed border-white/10 rounded-2xl py-14 px-8
                   hover:border-navy-500/50 hover:bg-navy-900/10
                   transition-all duration-300 group"
        onClick={handleClick}
      >
        {isLoading ? (
          <>
            <div className="spinner w-10 h-10" />
            <div>
              <h2 className="text-lg font-semibold text-white mb-1">Opening PDF...</h2>
              <p className="text-sm text-slate-500">Please wait while we load your document</p>
            </div>
          </>
        ) : (
          <>
            {/* Icon cluster */}
            <div className="relative">
              <div className="w-20 h-20 bg-gradient-to-br from-navy-600 to-blue-700 rounded-2xl
                              flex items-center justify-center shadow-lg shadow-navy-900/50
                              group-hover:scale-105 transition-transform duration-300">
                <FileText className="w-10 h-10 text-white" />
              </div>
              <div className="absolute -top-2 -right-2 w-8 h-8 bg-surface-800 border-2 border-surface-950
                              rounded-full flex items-center justify-center">
                <Upload className="w-4 h-4 text-navy-400" />
              </div>
            </div>

            <div>
              <h2 className="text-xl font-bold text-white mb-2">Open a PDF to get started</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Drag & drop a PDF file here, or click to browse.
                <br />
                All editing happens locally in your browser.
              </p>
            </div>

            <button className="btn-primary px-8 py-3 text-sm font-semibold rounded-xl shadow-lg
                               shadow-navy-900/40 hover:scale-105 transition-transform duration-150">
              <Upload className="w-4 h-4" />
              Choose PDF File
            </button>

            {/* Feature pills */}
            <div className="flex flex-wrap gap-2 justify-center">
              {[
                'Edit Text', 'Add Images', 'Highlight', 'Redact', 'Draw', 'Stamps',
                'Find & Replace', 'Spell Check'
              ].map(f => (
                <span key={f} className="text-[11px] bg-surface-800 border border-white/10
                                        text-slate-400 px-2.5 py-1 rounded-full">
                  {f}
                </span>
              ))}
            </div>

            {/* Privacy note */}
            <div className="privacy-badge">
              <Shield className="w-3 h-3" />
              <span>Your files never leave your device — 100% private</span>
            </div>
          </>
        )}
      </div>

      {/* Developer & Contact Information */}
      <footer className="max-w-md w-full bg-surface-900/70 border border-white/10 rounded-xl px-5 py-4 text-center space-y-2.5 shadow-lg">
        <div className="text-sm sm:text-base text-slate-300">
          Developed by <span className="text-white font-semibold">{DEVELOPER_INFO.name}</span>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-x-6 gap-y-2 text-sm">
          <a
            href={`mailto:${DEVELOPER_INFO.email}`}
            className="inline-flex items-center gap-2 text-slate-200 hover:text-blue-400 transition-colors font-medium"
          >
            <Mail className="w-4 h-4 text-navy-400" />
            <span>{DEVELOPER_INFO.email}</span>
          </a>
          <a
            href={`tel:${DEVELOPER_INFO.cellHref}`}
            className="inline-flex items-center gap-2 text-slate-200 hover:text-blue-400 transition-colors font-medium"
          >
            <Phone className="w-4 h-4 text-navy-400" />
            <span>{DEVELOPER_INFO.cell}</span>
          </a>
        </div>
      </footer>
    </div>
  )
}
