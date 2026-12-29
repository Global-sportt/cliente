import { billingKeys } from './billingKeys';
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestForCurrentSession } from '../../api/client';
import { formatPlanAmount, formatBillingDate } from '../../lib/plans';
import { chargeOutcomeUncertain } from '../../lib/subscriptionCheckout';

const base = '/admin/billing/campaigns';
type Campaign = {
  code: string;
  planId: string;
  percent: number;
  maxUses: number;
  minimumPaid: number;
  startsAt: string;
  endsAt: string;
  recoveredOnly: boolean;
  periodicity?:string|null;
  showOnRecovery?:boolean;
};
type Created = Campaign & { id: string; _count: { redemptions: number } };

export function Campaigns() {
  const [open, setOpen] = useState(false);
  return (
    <section className="dash-card billing-tools" id="campanas">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Campañas y cupones
      </button>
      {open && <ManageCampaigns />}
    </section>
  );
}

function ManageCampaigns() {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: billingKeys.campaigns,
    gcTime: 0,
    queryFn: () => requestForCurrentSession<Created[]>(base),
  });
  const create = useMutation({
    mutationFn: (data: Campaign) => requestForCurrentSession(base, { method: 'POST', data }),
    retry: false,
    onSuccess: () => client.invalidateQueries({queryKey:billingKeys.campaigns}),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values: Campaign = {
      code: String(form.get('code')).toUpperCase(),
      planId: String(form.get('plan')),
      percent: Number(form.get('percent')),
      maxUses: Number(form.get('maxUses')),
      minimumPaid: Number(form.get('minimumPaid')),
      recoveredOnly: form.has('recoveredOnly') || form.has('showOnRecovery'),
      showOnRecovery:form.has('showOnRecovery'),
      periodicity:String(form.get('periodicity'))||null,
      startsAt: new Date(form.get('start') + 'T00:00:00-05:00').toISOString(),
      endsAt: new Date(form.get('end') + 'T23:59:59.999-05:00').toISOString(),
    };
    if (
      window.confirm(
        '¿Crear ' +
          values.code +
          ' con ' +
          values.percent +
          '% de descuento para hasta ' +
          values.maxUses +
          ' sedes?',
      )
    )
      create.mutate(values);
  }
  return (
    <>
      <p>
        Una renovación por sede. El cupón se reserva durante la vigencia en hora de Colombia. Se
        aplica si se conserva el plan elegido. No se acumula con otro cupón.
      </p>
      <form onSubmit={submit} className="dash-form">
        <label>
          Código{' '}
          <input
            required
            name="code"
            pattern="(?:[A-Za-z0-9_]|-){4,32}"
            minLength={4}
            maxLength={32}
          />
        </label>
        <label>
          Plan{' '}
          <select name="plan">
            <option value="basic">Básico</option>
            <option value="premium">Premium</option>
          </select>
        </label>
        <label>
          Periodicidad de la renovación
          <select name="periodicity">
            <option value="">Todas</option><option value="monthly">Mensual</option>
            <option value="quarterly">Trimestre anticipado</option>
            <option value="yearly">Año anticipado</option>
          </select>
        </label>
        <label>
          Descuento (%) <input required type="number" name="percent" min={1} max={99} />
        </label>
        <label>
          Usos totales <input required type="number" name="maxUses" min={1} max={1000000} />
        </label>
        <label>
          Períodos pagados requeridos{' '}
          <input required type="number" name="minimumPaid" min={0} max={1200} defaultValue={0} />
        </label>
        <label>
          Desde <input required type="date" name="start" />
        </label>
        <label>
          Hasta <input required type="date" name="end" />
        </label>
        <label>
          <input type="checkbox" name="recoveredOnly" /> Solo sedes reactivadas tras una suspensión
        </label>
        <label><input type="checkbox" name="showOnRecovery" /> Publicar este código solo para sedes suspendidas o reactivadas. El descuento se aplica a la siguiente renovación tras reactivar.</label>
        <button type="submit" disabled={create.isPending}>
          Crear campaña
        </button>
      </form>
      {create.error && (
        <p role="alert">
          No se pudo crear la campaña. Revisa que el código sea único y las fechas válidas.
        </p>
      )}
      {create.isSuccess && <p role="status">Campaña creada.</p>}
      {list.error && <p role="alert">No se pudieron consultar las campañas.</p>}
      {list.data?.map((item) => (
        <p key={item.id}>
          <strong>{item.code}</strong> · {item.planId} · {item.percent}% · {item._count.redemptions}
          /{item.maxUses} usos · {formatBillingDate(item.startsAt)} a{' '}
          {formatBillingDate(item.endsAt)}
          {' · '}Mínimo de períodos pagados {item.minimumPaid}
          {' · '}{item.periodicity==='quarterly'?'Trimestral':item.periodicity==='yearly'?'Anual':item.periodicity==='monthly'?'Mensual':'Todas las periodicidades'}
          {item.recoveredOnly ? ' · Solo reactivadas' : ''}
        </p>
      ))}
    </>
  );
}

export function RenewalCoupon({
  venue,
  amount,
  refresh,
}: {
  venue: string;
  amount?: string;
  refresh: () => unknown;
}) {
  const [code, setCode] = useState('');
  const client = useQueryClient();
  const apply = useMutation({
    mutationFn: () =>
      requestForCurrentSession<{ amountMinor: string }>(
        '/establishments/' + encodeURIComponent(venue) + '/subscription/coupon',
        { method: 'POST', data: { code: code.trim().toUpperCase() } },
      ),
    onSuccess: () => Promise.all([refresh(), client.invalidateQueries({queryKey:billingKeys.venueOffers(venue)})]),
    onError: async (error) => {
      // Red, timeout o 5xx: la API pudo reservar el cupón aunque no llegara la
      // respuesta. No es un rechazo confirmado: se espera la nueva lectura de la
      // suscripción y hasta entonces la mutación sigue pendiente, sin permitir
      // otro intento. Un 409 legítimo conserva su mensaje de rechazo.
      if (!chargeOutcomeUncertain(error)) return;
      await refresh();
    },
    retry: false,
  });
  const uncertain = apply.isError && chargeOutcomeUncertain(apply.error);
  const price = amount;
  if (price)
    return (
      <p role="status">
        Próxima renovación con cupón {formatPlanAmount(price)} si mantienes el plan seleccionado.
      </p>
    );
  return (
    <details>
      <summary>Aplicar cupón a la próxima renovación</summary>
      {apply.isSuccess && <p role="status">Solicitud enviada. Verifica el estado para consultar el descuento vigente.</p>}
      <p>Solo puedes reservar un cupón por período. Si cambias de plan, perderás el descuento.</p>
      <label>
        Código de cupón{' '}
        <input value={code} maxLength={32} onChange={(e) => setCode(e.target.value)} />
      </label>
      <button
        type="button"
        disabled={apply.isPending || code.trim().length < 4}
        onClick={() => apply.mutate()}
      >
        Reservar cupón
      </button>
      {uncertain ? (
        <p role="alert">
          No recibimos la respuesta del proveedor. Consultamos tu suscripción: verifica el
          descuento antes de reservar otro cupón.
        </p>
      ) : apply.error && (
        <p role="alert">
          El cupón no está disponible para esta renovación. Verifica el código, el plan y la
          vigencia.
        </p>
      )}
    </details>
  );
}

export function RecoveryOffers({venue,paused}:{venue:string;paused:boolean}){
  const offers=useQuery({queryKey:billingKeys.offers(venue, paused),retry:false,gcTime:0,
    queryFn:()=>requestForCurrentSession<Array<{code:string;percent:number;endsAt:string}>>(
      '/establishments/'+encodeURIComponent(venue)+'/subscription/recovery-offers')});
  if(!Array.isArray(offers.data)||!offers.data.length)return null;
  return <section className="plan-checkout-note">
    <h4>Ofertas de recuperación</h4>
    {paused && <p>Una vez reactivada la sede, reserva un cupón para la siguiente renovación. El saldo pendiente se mantiene.</p>}
    {offers.data.map(o=><p key={o.code}>{o.percent}% con <strong>{o.code}</strong> · Reservar antes del {formatBillingDate(o.endsAt)}. Sujeto a cupos.</p>)}
  </section>;
}
