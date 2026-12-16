import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Menu, X, ArrowRight, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export function Navbar({ serverStatus = 'online' }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isAuthenticated } = useAuth();

  return (
    <nav className="border-b border-neutral-800 bg-neutral-950/80 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="h-9 w-9 rounded-lg bg-green-600 flex items-center justify-center font-bold text-white shadow-lg shadow-green-950/40 group-hover:bg-green-500 transition">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white flex items-center gap-1.5">
                APIForge
                <span className="text-[10px] font-semibold tracking-wider uppercase px-1.5 py-0.5 rounded bg-neutral-950 text-neutral-400 border border-neutral-800/80">
                  k6
                </span>
              </span>
              <p className="text-[10px] text-neutral-400 font-medium">Load-Testing Platform</p>
            </div>
          </Link>

          {/* Action CTAs */}
          <div className="hidden md:flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-neutral-900 border border-neutral-800 text-neutral-300 mr-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  serverStatus === 'online' ? 'bg-neutral-400 animate-pulse' : 'bg-neutral-400'
                }`}
              />
              <span className="capitalize">{serverStatus}</span>
            </div>

            {isAuthenticated && user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-green-600 hover:bg-green-500 px-3.5 py-2 rounded-lg transition shadow-sm shadow-neutral-950"
              >
                <User className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="text-xs font-medium text-neutral-300 hover:text-white px-3 py-2 transition"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white bg-green-600 hover:bg-green-500 px-3.5 py-2 rounded-lg transition shadow-sm shadow-neutral-950"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu trigger */}
          <div className="md:hidden flex items-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="text-neutral-400 hover:text-white p-2"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-neutral-800 bg-neutral-950 px-4 pt-3 pb-5 space-y-3">
          <div className="pt-2 border-t border-neutral-800 flex flex-col gap-2">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center text-sm font-medium text-neutral-300 hover:text-white py-1.5"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-green-600 px-4 py-2.5 rounded-lg"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            ) : (
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium text-white bg-green-600 px-4 py-2.5 rounded-lg"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}

export default Navbar;
