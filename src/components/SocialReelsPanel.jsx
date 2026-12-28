import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { deleteReel, getReels, saveReel } from '../services/api.js'
import { withNotification } from '../services/notifications.js'

function createReel() {
  return {
    id: `reel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    href: '',
    isPublished: true,
    isNew: true,
  }
}

function SocialReelsPanel({ role }) {
  const [reels, setReels] = useState([])
  const [originalReels, setOriginalReels] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  const hasDrafts = reels.some((reel) => reel.isNew)
  const showActions = role.canDelete || hasDrafts
  const canSave = role.canEdit || (role.canAdd && hasDrafts)

  useEffect(() => {
    let active = true

    getReels()
      .then((loadedReels) => {
        if (active) {
          setReels(loadedReels)
          setOriginalReels(loadedReels)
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
      const loadedReels = await withNotification(
        () => getReels(),
        { loading: 'Loading social reels...', success: 'Social reels refreshed.' },
      )
      setReels(loadedReels)
      setOriginalReels(loadedReels)
      setHasLoaded(true)
    } catch {
      return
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
    if (!canSave) {
      return
    }

    const retainedIds = new Set(reels.filter((reel) => !reel.isNew).map((reel) => reel.id))
    const removedReels = role.canDelete
      ? originalReels.filter((reel) => !retainedIds.has(reel.id))
      : []
    if (
      removedReels.length > 0
      && !window.confirm(`Permanently delete ${removedReels.length} social reel${removedReels.length === 1 ? '' : 's'}?`)
    ) {
      return
    }

    setIsSaving(true)
    setError('')
    setStatus('')

    try {
      const savedReels = await withNotification(async () => {
        // Encoders can append reels without renumbering existing records.
        let lastOrder = originalReels.reduce((max, reel) => Math.max(max, Number(reel.sortOrder) || 0), 0)
        for (const [index, reel] of reels.entries()) {
          if (reel.isNew ? role.canAdd : role.canEdit) {
            const sortOrder = role.canEdit ? index + 1 : ++lastOrder
            await saveReel({ ...reel, sortOrder })
          }
        }
        for (const reel of removedReels) {
          await deleteReel(reel.id)
        }
        return getReels()
      }, {
        loading: 'Saving social reels...',
        success: 'Social reels saved successfully.',
      })
      setReels(savedReels)
      setOriginalReels(savedReels)
      setStatus('Social reels saved successfully.')
    } catch {
      return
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
          <p>Social media links and their display order on the website.</p>
        </div>
        {role.canAdd && (
          <button
            className="secondary-button"
            disabled={isLoading || isSaving || !hasLoaded}
            onClick={() => {
              setReels((currentReels) => [...currentReels, createReel()])
              toast.info('Reel added. Save changes to create it.')
            }}
            type="button"
          >
            <span aria-hidden="true">＋</span>
            Add Reel
          </button>
        )}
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
        <p className="reels-empty-state">Unable to load reels.</p>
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
                  {showActions && <th scope="col">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {reels.map((reel, index) => (
                  <tr key={reel.id}>
                    <td className="reel-order-cell">
                      <span>{index + 1}</span>
                      {role.canEdit && (
                        <>
                          <button
                            aria-label={`Move reel ${index + 1} up`}
                            className="reel-order-button"
                            disabled={isSaving || index === 0}
                            onClick={() => moveReel(index, -1)}
                            type="button"
                          >
                            ↑
                          </button>
                          <button
                            aria-label={`Move reel ${index + 1} down`}
                            className="reel-order-button"
                            disabled={isSaving || index === reels.length - 1}
                            onClick={() => moveReel(index, 1)}
                            type="button"
                          >
                            ↓
                          </button>
                        </>
                      )}
                    </td>
                    {(reel.isNew ? role.canAdd : role.canEdit) ? (
                      <>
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
                      </>
                    ) : (
                      <>
                        <td>{reel.title}</td>
                        <td>{reel.href}</td>
                        <td>{reel.isPublished ? 'Yes' : 'No'}</td>
                      </>
                    )}
                    {showActions && (
                      <td>
                        {(reel.isNew || role.canDelete) && (
                          <button
                            className="table-remove-button"
                            disabled={isSaving}
                            onClick={() => {
                              setReels((current) => current.filter((_, reelIndex) => reelIndex !== index))
                              setStatus('')
                              if (!reel.isNew) {
                                toast.info('Reel removed from the list. Save changes to delete it.')
                              }
                            }}
                            type="button"
                          >
                            {reel.isNew ? 'Cancel' : 'Remove'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {reels.length === 0 && (
                  <tr>
                    <td className="table-empty-state" colSpan={showActions ? 5 : 4}>No social reels yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {canSave && (
            <div className="reels-save-row">
              <button className="primary-button reels-save-button" disabled={isSaving} type="submit">
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          )}
        </form>
      )}
    </>
  )
}

export default SocialReelsPanel
