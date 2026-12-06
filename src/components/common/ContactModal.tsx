import { X, Mail, Phone, User, FileText } from 'lucide-react'

export const DEVELOPER_INFO = {
  name: 'Shahid Hussain',
  email: 'Shahid56tk@hotmail.com',
  cell: '+92 308 6254086',
  cellHref: '+923086254086',
} as const

interface ContactModalProps {
  open: boolean
  onClose: () => void
}

export default function ContactModal({ open, onClose }: ContactModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-surface-800 border border-white/10 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-gradient-to-br from-navy-500 to-blue-600 rounded-lg flex items-center justify-center">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <span className="text-base font-semibold text-white">About & Contact</span>
          </div>
          <button
            className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10"
            onClick={onClose}
            aria-label="Close contact dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            100% client-side PDF Editor. All document viewing, editing, and exporting happen locally in your browser.
          </p>

          <div className="space-y-3.5 bg-surface-900/80 border border-white/10 rounded-xl p-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-navy-600/20 border border-navy-500/30 flex items-center justify-center flex-shrink-0">
                <User className="w-5 h-5 text-navy-400" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">Developed by</div>
                <div className="text-base font-semibold text-white">{DEVELOPER_INFO.name}</div>
              </div>
            </div>

            <div className="h-px bg-white/5" />

            <a
              href={`mailto:${DEVELOPER_INFO.email}`}
              className="flex items-center gap-3.5 group"
            >
              <div className="w-10 h-10 rounded-lg bg-navy-600/20 border border-navy-500/30 flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5 text-navy-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs uppercase tracking-wider text-slate-400">Email</div>
                <div className="text-base font-medium text-slate-100 group-hover:text-blue-400 transition-colors truncate">
                  {DEVELOPER_INFO.email}
                </div>
              </div>
            </a>

            <div className="h-px bg-white/5" />

            <a
              href={`tel:${DEVELOPER_INFO.cellHref}`}
              className="flex items-center gap-3.5 group"
            >
              <div className="w-10 h-10 rounded-lg bg-navy-600/20 border border-navy-500/30 flex items-center justify-center flex-shrink-0">
                <Phone className="w-5 h-5 text-navy-400" />
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-400">Cell</div>
                <div className="text-base font-medium text-slate-100 group-hover:text-blue-400 transition-colors">
                  {DEVELOPER_INFO.cell}
                </div>
              </div>
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
