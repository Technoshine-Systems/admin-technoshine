import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { deleteEmployee, getEmployees, saveEmployee } from '../services/api.js'
import { withNotification } from '../services/notifications.js'

const orgGroups = [
  { value: 'board', label: 'Board' },
  { value: 'leadership', label: 'Leadership' },
  { value: 'dept', label: 'Department' },
  { value: 'staff', label: 'Staff' },
]

function createEmployee() {
  return {
    clientId: `new-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    employeeId: '',
    name: '',
    position: '',
    department: '',
    orgGroup: 'staff',
    reportsTo: '',
    address: '',
    emergencyContactName: '',
    emergencyContactNumber: '',
    photoUrl: '',
    signatureUrl: '',
    status: 'active',
    isPublished: true,
    isNew: true,
  }
}

function EmployeesPanel() {
  const [employees, setEmployees] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [hasLoaded, setHasLoaded] = useState(false)

  async function refreshEmployees() {
    setError('')
    const records = await getEmployees()
    setEmployees(records)
  }

  useEffect(() => {
    let active = true

    getEmployees()
      .then((records) => {
        if (active) {
          setEmployees(records)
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

  function updateEmployee(employeeKey, changes) {
    setEmployees((currentEmployees) =>
      currentEmployees.map((employee) => {
        const key = employee.clientId || employee.id
        if (key !== employeeKey) {
          return employee
        }

        return {
          ...employee,
          ...changes,
          ...(changes.isPublished ? { deletedAt: null } : {}),
        }
      }),
    )
    setStatus('')
  }

  async function handleSave(employee) {
    if (
      !employee.employeeId.trim() ||
      !employee.name.trim() ||
      !employee.position.trim() ||
      !employee.department.trim()
    ) {
      toast.error('Employee ID, name, position, and department are required.')
      return
    }

    if (employee.photoUrl && !URL.canParse(employee.photoUrl)) {
      toast.error('Enter a valid photo URL.')
      return
    }

    const employeeKey = employee.clientId || employee.id
    setSavingId(employeeKey)
    setError('')
    setStatus('')

    try {
      await withNotification(async () => {
        await saveEmployee(employee)
        await refreshEmployees()
      }, {
        loading: 'Saving employee...',
        success: 'Employee saved successfully.',
      })
      setStatus(`${employee.name} saved to the employees table.`)
    } catch {
      return
    } finally {
      setSavingId('')
    }
  }

  async function handleDelete(employee) {
    if (!window.confirm(`Permanently delete ${employee.name || employee.employeeId}?`)) {
      return
    }

    const employeeKey = employee.clientId || employee.id
    setSavingId(employeeKey)
    setError('')
    setStatus('')

    try {
      await withNotification(async () => {
        await deleteEmployee(employee.id || employee.employeeId)
        await refreshEmployees()
      }, {
        loading: 'Deleting employee...',
        success: 'Employee deleted successfully.',
      })
      setStatus(`${employee.name} deleted.`)
    } catch {
      return
    } finally {
      setSavingId('')
    }
  }

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">WEBSITE CONTENT</p>
          <h1>Employees</h1>
          <p>Manage employee records stored in the employees database table.</p>
        </div>
        <button
          className="secondary-button"
          disabled={isLoading || !hasLoaded}
          onClick={() => {
            setEmployees((currentEmployees) => [...currentEmployees, createEmployee()])
            toast.info('Employee form added. Save it to create the record.')
          }}
          type="button"
        >
          <span aria-hidden="true">＋</span>
          Add Employee
        </button>
      </section>

      {error && <div className="alert dashboard-alert" role="alert">{error}</div>}
      {status && <p className="table-status" role="status">{status}</p>}

      {isLoading ? (
        <p className="table-empty-state" aria-live="polite">Loading employees...</p>
      ) : (
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Employee ID</th>
                <th scope="col">Name</th>
                <th scope="col">Position</th>
                <th scope="col">Department</th>
                <th scope="col">Group</th>
                <th scope="col">Reports to</th>
                <th scope="col">Address</th>
                <th scope="col">Emergency contact</th>
                <th scope="col">Emergency number</th>
                <th scope="col">Photo URL</th>
                <th scope="col">Signature URL</th>
                <th scope="col">Active</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => {
                const employeeKey = employee.clientId || employee.id
                const isSaving = savingId === employeeKey

                return (
                  <tr key={employeeKey}>
                    <td>
                      <input
                        aria-label="Employee ID"
                        maxLength={30}
                        onChange={(event) => updateEmployee(employeeKey, { employeeId: event.target.value })}
                        required
                        value={employee.employeeId}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Name"
                        maxLength={190}
                        onChange={(event) => updateEmployee(employeeKey, { name: event.target.value })}
                        required
                        value={employee.name}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Position"
                        maxLength={190}
                        onChange={(event) => updateEmployee(employeeKey, { position: event.target.value })}
                        required
                        value={employee.position}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Department"
                        maxLength={120}
                        onChange={(event) => updateEmployee(employeeKey, { department: event.target.value })}
                        required
                        value={employee.department}
                      />
                    </td>
                    <td>
                      <select
                        aria-label="Group"
                        onChange={(event) => updateEmployee(employeeKey, { orgGroup: event.target.value })}
                        value={employee.orgGroup}
                      >
                        {orgGroups.map((group) => (
                          <option key={group.value} value={group.value}>{group.label}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label="Reports to employee ID"
                        maxLength={30}
                        onChange={(event) => updateEmployee(employeeKey, { reportsTo: event.target.value })}
                        value={employee.reportsTo}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Address"
                        maxLength={500}
                        onChange={(event) => updateEmployee(employeeKey, { address: event.target.value })}
                        value={employee.address || ''}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Emergency contact name"
                        maxLength={190}
                        onChange={(event) => updateEmployee(employeeKey, { emergencyContactName: event.target.value })}
                        value={employee.emergencyContactName || ''}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Emergency contact number"
                        maxLength={50}
                        onChange={(event) => updateEmployee(employeeKey, { emergencyContactNumber: event.target.value })}
                        value={employee.emergencyContactNumber || ''}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Photo URL"
                        maxLength={500}
                        onChange={(event) => updateEmployee(employeeKey, { photoUrl: event.target.value })}
                        type="url"
                        value={employee.photoUrl}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Signature URL"
                        maxLength={500}
                        onChange={(event) => updateEmployee(employeeKey, { signatureUrl: event.target.value })}
                        type="url"
                        value={employee.signatureUrl || ''}
                      />
                    </td>
                    <td className="table-checkbox-cell">
                      <input
                        aria-label={`Active: ${employee.name || employee.employeeId || 'new employee'}`}
                        checked={employee.isPublished}
                        onChange={(event) => updateEmployee(employeeKey, { isPublished: event.target.checked })}
                        type="checkbox"
                      />
                    </td>
                    <td className="table-actions-cell">
                      <button
                        className="table-save-button"
                        disabled={isSaving}
                        onClick={() => handleSave(employee)}
                        type="button"
                      >
                        {isSaving ? 'Saving...' : 'Save'}
                      </button>
                      {!employee.isNew && (
                        <button
                          className="table-remove-button"
                          disabled={isSaving}
                          onClick={() => handleDelete(employee)}
                          type="button"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {employees.length === 0 && (
                <tr>
                  <td className="table-empty-state" colSpan="13">No employee records found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

export default EmployeesPanel
