import { useEffect, useState } from 'react'
import { getReels, saveReels } from '../services/api.js'

function createReel() {
  return {
    id: `reel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    href: '',
    isPublished: true,
  }
}

function SocialReelsPanel() {
  const [reels, setReels] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    let active = true

    getReels()
      .then((loadedReels) => {
        if (active) {
          setReels(loadedReels)
          setHasLoaded(true)
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message)
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function retryLoading() {
    setIsLoading(true)
    setError('')
    try {
      setReels(await getReels())
      setHasLoaded(true)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }

  function updateReel(index, changes) {
    setReels((currentReels) =>
      currentReels.map((reel, reelIndex) =>
        reelIndex === index ? { ...reel, ...changes } : reel,
      ),
    )
    setStatus('')
  }

  function moveReel(index, offset) {
    setReels((currentReels) => {
      const nextIndex = index + offset
      if (nextIndex < 0 || nextIndex >= currentReels.length) {
        return currentReels
      }

      const reordered = [...currentReels]
      const [reel] = reordered.splice(index, 1)
      reordered.splice(nextIndex, 0, reel)
      return reordered
    })
    setStatus('')
  }

  async function handleSave(event) {
    event.preventDefault()
    if (reels.length === 0 && !window.confirm('This will remove all social reels from the social_reels table. Continue?')) {
      return
    }

    setIsSaving(true)
    setError('')
    setStatus('')

    try {
      await saveReels(reels.map((reel, index) => ({
        ...reel,
        sortOrder: index + 1,
      })))
      setStatus('Social reels saved to the database.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">WEBSITE CONTENT</p>
          <h1>Social Reels</h1>
          <p>Manage the reels saved in your social_reels database table.</p>
        </div>
        <button
          className="secondary-button"
          disabled={isLoading || !hasLoaded}
          onClick={() => setReels((currentReels) => [...currentReels, createReel()])}
          type="button"
        >
          <span aria-hidden="true">＋</span>
          Add Reel
        </button>
      </section>

      {error && (
        <div className="alert dashboard-alert" role="alert">
          {error}
          {!hasLoaded && !isLoading && (
            <button className="alert-action" onClick={retryLoading} type="button">Try again</button>
          )}
        </div>
      )}
      {status && <p className="reels-status" role="status">{status}</p>}

      {isLoading ? (
        <p className="reels-empty-state" aria-live="polite">Loading social reels...</p>
      ) : !hasLoaded ? (
        <p className="reels-empty-state">Unable to load reels. Try again before editing.</p>
      ) : (
        <form className="reels-form" onSubmit={handleSave}>
          <div className="table-scroll">
            <table className="admin-table reels-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Title</th>
                  <th scope="col">Reel URL</th>
                  <th scope="col">Published</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reels.map((reel, index) => (
                  <tr key={reel.id}>
                    <td className="reel-order-cell">
                      <span>{index + 1}</span>
                      <button
                        aria-label={`Move reel ${index + 1} up`}
                        className="reel-order-button"
                        disabled={index === 0}
                        onClick={() => moveReel(index, -1)}
                        type="button"
                      >
                        ↑
                      </button>
                      <button
                        aria-label={`Move reel ${index + 1} down`}
                        className="reel-order-button"
                        disabled={index === reels.length - 1}
                        onClick={() => moveReel(index, 1)}
                        type="button"
                      >
                        ↓
                      </button>
                    </td>
                    <td>
                      <input
                        aria-label={`Reel ${index + 1} title`}
                        maxLength={190}
                        onChange={(event) => updateReel(index, { title: event.target.value })}
                        required
                        value={reel.title}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Reel ${index + 1} URL`}
                        maxLength={500}
                        onChange={(event) => updateReel(index, { href: event.target.value })}
                        placeholder="https://www.facebook.com/reel/..."
                        required
                        type="url"
                        value={reel.href}
                      />
                    </td>
                    <td className="table-checkbox-cell">
                      <input
                        aria-label={`Published: ${reel.title || `reel ${index + 1}`}`}
                        checked={reel.isPublished}
                        onChange={(event) => updateReel(index, { isPublished: event.target.checked })}
                        type="checkbox"
                      />
                    </td>
                    <td>
                      <button
                        className="table-remove-button"
                        onClick={() => {
                          setReels((currentReels) => currentReels.filter((_, reelIndex) => reelIndex !== index))
                          setStatus('')
                        }}
                        type="button"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
                {reels.length === 0 && (
                  <tr>
                    <td className="table-empty-state" colSpan="5">No social reels yet. Add one to get started.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="reels-save-row">
            <button className="primary-button reels-save-button" disabled={isSaving} type="submit">
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </>
  )
}

export default SocialReelsPanel
