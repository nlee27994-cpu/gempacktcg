import { Link } from 'react-router-dom'

export default function NotFound({ message = "We couldn't find that page." }) {
  return (
    <div className="page py-24 text-center">
      <h1 className="text-3xl font-bold">Not found</h1>
      <p className="mt-2 text-slate-400">{message}</p>
      <Link to="/" className="btn-primary mt-6">Go to the home page</Link>
    </div>
  )
}
