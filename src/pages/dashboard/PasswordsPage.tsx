import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { setUserPassword } from '../../api/adminUsers';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/Alert';
import { PasswordField } from '../../components/PasswordField';
import { useMasterAccess } from '../../dashboard/useMasterAccess';
import { resetPasswordSchema, type ResetPasswordValues } from '../../lib/schemas';
import type { PublicUser } from '../../api/types';

export function PasswordsPage() {
  const { user } = useAuth();
  const { isMaster, checking, users, error, denied } = useMasterAccess();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [visibilityKey, setVisibilityKey] = useState(0);
  const queryClient = useQueryClient();

  const selected = users.find((item) => item.id === selectedId) ?? null;
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return users;
    return users.filter((item) => {
      const name = item.displayName?.toLowerCase() ?? '';
      return name.includes(term) || item.email.toLowerCase().includes(term);
    });
  }, [query, users]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const mutation = useMutation({
    mutationFn: (password: string) => setUserPassword(selectedId ?? '', password),
    onSuccess: async (result) => {
      setDone(result.message);
      reset();
      // Al guardar, los campos vuelven a empezar ocultos.
      setVisibilityKey((key) => key + 1);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    if (!selected) return;
    setDone(null);
    try {
      await mutation.mutateAsync(values.password);
    } catch {
      // El aviso lee mutation.error.
    }
  });

  if (checking) {
    return <p className="dash-empty">Comprobando el acceso del maestro…</p>;
  }

  if (!isMaster) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Contraseñas</h2>
            <p>Solo el maestro puede cambiar la contraseña de cualquier usuario.</p>
          </div>
        </header>
        {denied ? (
          <p className="dash-empty">Tu cuenta no tiene permiso de maestro.</p>
        ) : (
          <Alert error={error} />
        )}
      </section>
    );
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Contraseñas</h2>
          <p>Elige una cuenta y define una contraseña nueva. Se cierran sus sesiones.</p>
        </div>
      </header>
      <div className="dash-split">
        <div className="dash-card">
          <label className="dash-password-search">
            Buscar
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre o correo"
            />
          </label>
          {visible.length === 0 ? (
            <p className="dash-empty">No hay usuarios con ese criterio.</p>
          ) : (
            <ul className="dash-password-list">
              {visible.map((item) => (
                <li key={item.id}>
                  <UserRow
                    user={item}
                    selected={item.id === selectedId}
                    self={item.id === user?.id}
                    onSelect={() => {
                      setSelectedId(item.id);
                      setDone(null);
                      mutation.reset();
                      reset();
                      // Cambiar de cuenta no hereda la contraseña visible.
                      setVisibilityKey((key) => key + 1);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <form className="dash-card dash-settings" onSubmit={(event) => void onSubmit(event)}>
          <h2>{selected ? selected.displayName?.trim() || selected.email : 'Nueva contraseña'}</h2>
          <p>
            {selected
              ? selected.id === user?.id
                ? 'Es tu cuenta. Al guardar, esta sesión también se cierra.'
                : selected.email
              : 'Selecciona un usuario de la lista.'}
          </p>
          <PasswordField
            key={`${selectedId ?? 'none'}-${visibilityKey}-password`}
            label="Nueva contraseña"
            autoComplete="new-password"
            placeholder="Mínimo 12 caracteres"
            disabled={!selected || mutation.isPending}
            error={errors.password?.message}
            {...register('password')}
          />
          <PasswordField
            key={`${selectedId ?? 'none'}-${visibilityKey}-confirm`}
            label="Repite la contraseña"
            autoComplete="new-password"
            placeholder="Repite la contraseña"
            disabled={!selected || mutation.isPending}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
          <Alert error={mutation.error} />
          {done && (
            <p className="dash-password-done" role="status">
              {done}
            </p>
          )}
          <button className="dash-lime" type="submit" disabled={!selected || mutation.isPending}>
            {mutation.isPending ? 'Actualizando…' : 'Cambiar contraseña'}
          </button>
        </form>
      </div>
    </section>
  );
}

function UserRow({
  user,
  selected,
  self,
  onSelect,
}: {
  user: PublicUser;
  selected: boolean;
  self: boolean;
  onSelect: () => void;
}) {
  const name = user.displayName?.trim() || user.email;
  return (
    <button
      type="button"
      className={selected ? 'dash-password-user is-on' : 'dash-password-user'}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span>
        <strong>{name}</strong>
        <small>{user.email}</small>
      </span>
      <em>{self ? 'Tú' : user.status === 'active' ? 'Activa' : 'Suspendida'}</em>
    </button>
  );
}
