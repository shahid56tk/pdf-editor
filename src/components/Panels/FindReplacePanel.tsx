import { X, Search, Replace, ChevronUp, ChevronDown } from 'lucide-react'
import { useState, useEffect, useCallback } from 'react'
import { useToolStore, type SearchMatch } from '@/store/toolStore'
import { useDocumentStore } from '@/store/documentStore'
import { useAnnotationStore } from '@/store/annotationStore'
import { extractPageTextRuns } from '@/core/pdfDocument'

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export default function FindReplacePanel() {
  const {
    setFindReplaceOpen,
    searchMatches,
    currentMatchIndex,
    setSearchMatches,
    setCurrentMatchIndex,
  } = useToolStore()
  const { pdfDocument, pages, setCurrentPage } = useDocumentStore()
  const replaceTextOnPage = useAnnotationStore((s) => s.replaceTextOnPage)

  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [useRegex, setUseRegex] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [regexError, setRegexError] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const buildMatcher = useCallback((): RegExp | null => {
    if (!findText) return null
    try {
      let pattern = useRegex ? findText : escapeRegex(findText)
      if (wholeWord) pattern = `\\b${pattern}\\b`
      const flags = matchCase ? 'g' : 'gi'
      setRegexError(null)
      return new RegExp(pattern, flags)
    } catch (err) {
      setRegexError((err as Error).message)
      return null
    }
  }, [findText, matchCase, wholeWord, useRegex])

  const scrollToMatch = useCallback((match: SearchMatch | undefined) => {
    if (!match) return
    setCurrentPage(match.pageNumber)
    document.getElementById(`page-${match.pageNumber}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }, [setCurrentPage])

  const runSearch = useCallback(async () => {
    setStatusMsg(null)
    if (!pdfDocument || !findText) {
      setSearchMatches([])
      return
    }
    const regex = buildMatcher()
    if (!regex) {
      setSearchMatches([])
      return
    }

    setIsSearching(true)
    const found: SearchMatch[] = []
    try {
      for (const pageInfo of pages) {
        const page = await pdfDocument.getPage(pageInfo.pageNumber)
        const runs = await extractPageTextRuns(page, pageInfo.rotation)
        page.cleanup()

        for (const run of runs) {
          regex.lastIndex = 0
          let m: RegExpExecArray | null
          while ((m = regex.exec(run.str)) !== null) {
            if (m[0].length === 0) {
              regex.lastIndex++
              continue
            }
            const len = Math.max(1, run.str.length)
            const matchLeft = run.left + (m.index / len) * run.width
            const matchWidth = Math.max(4, (m[0].length / len) * run.width)
            found.push({
              id: `${pageInfo.pageNumber}-${m.index}-${found.length}`,
              pageNumber: pageInfo.pageNumber,
              left: matchLeft,
              top: run.top,
              width: matchWidth,
              height: run.height,
              fontSize: run.fontSize,
              fontFamily: run.fontFamily,
              fullRunText: run.str,
              matchText: m[0],
              startIndex: m.index,
              endIndex: m.index + m[0].length,
            })
          }
        }
      }
      setSearchMatches(found, 0)
      if (found.length > 0) scrollToMatch(found[0])
    } finally {
      setIsSearching(false)
    }
  }, [pdfDocument, pages, findText, buildMatcher, setSearchMatches, scrollToMatch])

  useEffect(() => {
    const timer = setTimeout(() => {
      runSearch()
    }, 200)
    return () => clearTimeout(timer)
  }, [runSearch])

  const handleClose = () => {
    setSearchMatches([])
    setFindReplaceOpen(false)
  }

  const handleNext = () => {
    if (searchMatches.length === 0) return
    const nextIdx = (currentMatchIndex + 1) % searchMatches.length
    setCurrentMatchIndex(nextIdx)
    scrollToMatch(searchMatches[nextIdx])
  }

  const handlePrev = () => {
    if (searchMatches.length === 0) return
    const prevIdx = (currentMatchIndex - 1 + searchMatches.length) % searchMatches.length
    setCurrentMatchIndex(prevIdx)
    scrollToMatch(searchMatches[prevIdx])
  }

  const handleReplaceCurrent = () => {
    if (searchMatches.length === 0) return
    const match = searchMatches[currentMatchIndex]
    if (!match) return
    const ok = replaceTextOnPage(match.pageNumber, {
      left: match.left,
      top: match.top,
      width: match.width,
      height: match.height,
      oldText: match.matchText,
      newText: replaceText,
      fontSize: match.fontSize,
      fontFamily: match.fontFamily,
    })
    if (ok) {
      const remaining = searchMatches.filter((_, idx) => idx !== currentMatchIndex)
      setSearchMatches(remaining, Math.min(currentMatchIndex, Math.max(0, remaining.length - 1)))
      setStatusMsg('Replaced 1 match')
    }
  }

  const handleReplaceAll = () => {
    if (searchMatches.length === 0) return
    let count = 0
    for (const match of searchMatches) {
      const ok = replaceTextOnPage(match.pageNumber, {
        left: match.left,
        top: match.top,
        width: match.width,
        height: match.height,
        oldText: match.matchText,
        newText: replaceText,
        fontSize: match.fontSize,
        fontFamily: match.fontFamily,
      })
      if (ok) count++
    }
    setSearchMatches([])
    setStatusMsg(`Replaced ${count} match${count === 1 ? '' : 'es'}`)
  }

  return (
    <div className="absolute top-14 right-4 z-50 bg-surface-800 border border-white/10 rounded-xl
                    shadow-2xl w-80 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-navy-400" />
          <span className="text-sm font-semibold text-white">Find & Replace</span>
        </div>
        <button
          className="text-slate-500 hover:text-white transition-colors p-0.5 rounded"
          onClick={handleClose}
          title="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-2">
        {/* Find */}
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Find..."
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (e.shiftKey) handlePrev()
                else handleNext()
              } else if (e.key === 'Escape') {
                handleClose()
              }
            }}
            className="panel-input flex-1"
            autoFocus
          />
          <div className="flex gap-1">
            <button
              className="btn-ghost p-1.5"
              title="Previous match (Shift+Enter)"
              onClick={handlePrev}
              disabled={searchMatches.length === 0}
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              className="btn-ghost p-1.5"
              title="Next match (Enter)"
              onClick={handleNext}
              disabled={searchMatches.length === 0}
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Match count */}
        {findText && (
          <div className="text-[10px] text-slate-400 px-1 flex justify-between">
            <span>
              {regexError
                ? `Invalid regex: ${regexError}`
                : isSearching
                  ? 'Searching...'
                  : searchMatches.length > 0
                    ? `${currentMatchIndex + 1} of ${searchMatches.length} matches`
                    : '0 matches found'}
            </span>
            {statusMsg && <span className="text-emerald-400">{statusMsg}</span>}
          </div>
        )}

        {/* Replace */}
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Replace with..."
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            className="panel-input flex-1"
          />
          <button
            className="btn-ghost text-xs"
            title="Replace all matches"
            onClick={handleReplaceAll}
            disabled={searchMatches.length === 0}
          >
            All
          </button>
        </div>

        {/* Options */}
        <div className="flex gap-2 pt-1">
          {[
            { label: 'Aa', title: 'Match case', value: matchCase, set: setMatchCase },
            { label: 'W', title: 'Whole word', value: wholeWord, set: setWholeWord },
            { label: '.*', title: 'Use regex', value: useRegex, set: setUseRegex },
          ].map((opt) => (
            <button
              key={opt.label}
              title={opt.title}
              onClick={() => opt.set(!opt.value)}
              className={`px-2 py-1 text-[11px] rounded border transition-colors font-mono
                ${opt.value
                  ? 'bg-navy-700 border-navy-500 text-white'
                  : 'bg-surface-900 border-white/10 text-slate-400 hover:text-white'}`}
            >
              {opt.label}
            </button>
          ))}
          <div className="flex-1" />
          <button
            className="btn-primary text-xs py-1 px-3 disabled:opacity-40"
            onClick={handleReplaceCurrent}
            disabled={searchMatches.length === 0}
          >
            <Replace className="w-3 h-3" />
            Replace
          </button>
        </div>
      </div>
    </div>
  )
}
