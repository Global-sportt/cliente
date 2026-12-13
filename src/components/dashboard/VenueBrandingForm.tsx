import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  apiMessage,
  establishmentKeys,
  updateEstablishment,
  type EstablishmentDetail,
  type EstablishmentPatch,
} from '../../api/establishments';
import { assertSessionOwner, sessionOwner, type SessionOwner } from '../../api/sessionScope';
import {
  SPACE_IMAGE_ACCEPT,
  uploadEstablishmentImage,
  validateImageFile,
} from '../../api/uploads';
import { useOptionalAuth } from '../../auth/AuthProvider';

/** Mismo patrón que la restricción de la API y de la base. */
const BRAND_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const COLOR_ERROR = 'Usa un color hexadecimal como #082b55 o #08c.';

interface BrandingDraft {
  logoFile: File | null;
  bannerFile: File | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  /** Sesión que inició el guardado; los pasos tardíos se atan a ella. */
  startedBy: SessionOwner;
}

function currentBranding(detail: EstablishmentDetail) {
  return {
    logoUrl: detail.logoUrl ?? null,
    bannerUrl: detail.bannerUrl ?? null,
    primaryColor: detail.primaryColor ?? '',
    secondaryColor: detail.secondaryColor ?? '',
  };
}

/**
 * Identidad visual de la sede: logo, banner y colores de la ficha pública.
 *
 * Las imágenes viajan por la subida firmada de la sede (`kind=establishment`)
 * y se guardan con `PATCH /establishments/:id`; los colores se validan con el
 * patrón hexadecimal del contrato. `null` limpia cada campo, así que la ficha
 * pública vuelve a la marca por defecto. La API revalida el permiso
 * `establishment:update` sobre esta sede.
 */
export function VenueBrandingForm({
  establishmentId,
  detail,
  canEdit,
}: {
  establishmentId: string;
  detail: EstablishmentDetail;
  canEdit: boolean;
}) {
  const queryClient = useQueryClient();
  const auth = useOptionalAuth();
  // Espejo en vivo de la sesión: la continuación de la mutación corre después
  // de la subida, así que no puede leer la identidad del cierre del render.
  const ownerRef = useRef<SessionOwner>(sessionOwner(auth?.user?.id));
  ownerRef.current = sessionOwner(auth?.user?.id);
  const initial = currentBranding(detail);
  const [logoUrl, setLogoUrl] = useState(initial.logoUrl);
  const [bannerUrl, setBannerUrl] = useState(initial.bannerUrl);
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(initial.secondaryColor);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [colorError, setColorError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (draft: BrandingDraft) => {
      let nextLogo = draft.logoUrl;
      let nextBanner = draft.bannerUrl;
      if (draft.logoFile) {
        nextLogo = await uploadEstablishmentImage(
          establishmentId,
          draft.logoFile,
        );
      }
      if (draft.bannerFile) {
        // La subida firmada no pasa por el cliente del portal: el cambio de
        // sesión durante el PUT no lo detecta nadie más que este control.
        assertSessionOwner(draft.startedBy, ownerRef.current);
        nextBanner = await uploadEstablishmentImage(
          establishmentId,
          draft.bannerFile,
        );
      }

      const patch: EstablishmentPatch = {};
      if (nextLogo !== initial.logoUrl) patch.logoUrl = nextLogo;
      if (nextBanner !== initial.bannerUrl) patch.bannerUrl = nextBanner;

      const primary = draft.primaryColor.trim() || null;
      const secondary = draft.secondaryColor.trim() || null;
      if (primary !== initial.primaryColor) patch.primaryColor = primary;
      if (secondary !== initial.secondaryColor) patch.secondaryColor = secondary;

      // La marca se guarda solo en la sesión que subió las imágenes: si el
      // usuario cambió mientras viajaban, la URL pública no se escribe.
      assertSessionOwner(draft.startedBy, ownerRef.current);
      return updateEstablishment(establishmentId, patch);
    },
    onSuccess: async (updated) => {
      const branding = currentBranding(updated);
      setLogoUrl(branding.logoUrl);
      setBannerUrl(branding.bannerUrl);
      setPrimaryColor(branding.primaryColor);
      setSecondaryColor(branding.secondaryColor);
      setLogoFile(null);
      setBannerFile(null);
      setLogoPreview(null);
      setBannerPreview(null);
      setNotice(null);
      setSaved('Identidad visual actualizada.');
      // La ficha pública y el resto del panel leen el detalle cacheado: se
      // invalida tras guardar para que el cambio se vea sin recargar.
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.detail(establishmentId),
      });
    },
  });

  function resetFeedback() {
    setSaved(null);
    setNotice(null);
    if (mutation.isError) mutation.reset();
  }

  function chooseFile(kind: 'logo' | 'banner', file: File | null) {
    resetFeedback();
    setFileError(null);
    const setFile = kind === 'logo' ? setLogoFile : setBannerFile;
    const setPreview = kind === 'logo' ? setLogoPreview : setBannerPreview;
    setFile(null);
    setPreview(null);
    if (!file) return;

    const validation = validateImageFile(file);
    if (!validation.ok) {
      setFileError(`${kind === 'logo' ? 'Logo' : 'Banner'}: ${validation.error}`);
      return;
    }
    setFile(file);
    if (
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      setPreview(URL.createObjectURL(file));
    }
  }

  function removeImage(kind: 'logo' | 'banner') {
    resetFeedback();
    setFileError(null);
    if (kind === 'logo') {
      setLogoFile(null);
      setLogoPreview(null);
      setLogoUrl(null);
    } else {
      setBannerFile(null);
      setBannerPreview(null);
      setBannerUrl(null);
    }
  }

  function restoreDefault() {
    resetFeedback();
    setFileError(null);
    setColorError(null);
    setLogoFile(null);
    setBannerFile(null);
    setLogoPreview(null);
    setBannerPreview(null);
    setLogoUrl(null);
    setBannerUrl(null);
    setPrimaryColor('');
    setSecondaryColor('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;
    setColorError(null);
    setFileError(null);
    setSaved(null);

    const primary = primaryColor.trim();
    const secondary = secondaryColor.trim();
    const invalidColor = [primary, secondary].find(
      (color) => color !== '' && !BRAND_COLOR_PATTERN.test(color),
    );
    if (invalidColor !== undefined) {
      setNotice(null);
      setColorError(COLOR_ERROR);
      return;
    }

    const unchanged =
      !logoFile &&
      !bannerFile &&
      logoUrl === initial.logoUrl &&
      bannerUrl === initial.bannerUrl &&
      primary === initial.primaryColor &&
      secondary === initial.secondaryColor;
    if (unchanged) {
      setNotice('No hay cambios para guardar.');
      return;
    }

    setNotice(null);
    mutation.mutate({
      logoFile,
      bannerFile,
      logoUrl,
      bannerUrl,
      primaryColor,
      secondaryColor,
      startedBy: ownerRef.current,
    });
  }

  const logoSource = logoPreview ?? logoUrl;
  const bannerSource = bannerPreview ?? bannerUrl;

  return (
    <form className="dash-settings branding-form" onSubmit={submit}>
      <h2>Identidad visual</h2>
      <p>
        Logo, colores y banner de la ficha pública de la sede. Si dejas un campo
        vacío, la ficha usa la marca por defecto de Global Sport.
      </p>

      {!canEdit ? (
        <p className="field-hint" role="status">
          Tu membresía no tiene permiso para editar la identidad visual de esta
          sede. Pide a un dueño que revise tu acceso.
        </p>
      ) : null}

      <div className="branding-media">
        <div className="branding-field">
          <span className="branding-field-label">Logo</span>
          {logoSource ? (
            <img className="branding-logo-preview" src={logoSource} alt="Logo actual de la sede" />
          ) : (
            <span className="branding-placeholder">Marca por defecto</span>
          )}
          {canEdit ? (
            <>
              <label className="branding-file">
                Subir logo
                <input
                  type="file"
                  accept={SPACE_IMAGE_ACCEPT}
                  aria-label="Subir logo"
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    chooseFile('logo', event.target.files?.[0] ?? null)
                  }
                />
              </label>
              <button
                className="button button-ghost button-compact"
                type="button"
                onClick={() => removeImage('logo')}
                disabled={!logoSource}
              >
                Quitar logo
              </button>
            </>
          ) : null}
        </div>

        <div className="branding-field">
          <span className="branding-field-label">Banner</span>
          {bannerSource ? (
            <img
              className="branding-banner-preview"
              src={bannerSource}
              alt="Banner actual de la sede"
            />
          ) : (
            <span className="branding-placeholder">Marca por defecto</span>
          )}
          {canEdit ? (
            <>
              <label className="branding-file">
                Subir banner
                <input
                  type="file"
                  accept={SPACE_IMAGE_ACCEPT}
                  aria-label="Subir banner"
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    chooseFile('banner', event.target.files?.[0] ?? null)
                  }
                />
              </label>
              <button
                className="button button-ghost button-compact"
                type="button"
                onClick={() => removeImage('banner')}
                disabled={!bannerSource}
              >
                Quitar banner
              </button>
            </>
          ) : null}
        </div>
      </div>

      <label>
        Color primario
        <input
          value={primaryColor}
          onChange={(event) => {
            resetFeedback();
            setColorError(null);
            setPrimaryColor(event.target.value);
          }}
          placeholder="#082b55"
          maxLength={7}
          disabled={!canEdit}
          readOnly={!canEdit}
        />
      </label>
      <label>
        Color secundario
        <input
          value={secondaryColor}
          onChange={(event) => {
            resetFeedback();
            setColorError(null);
            setSecondaryColor(event.target.value);
          }}
          placeholder="#087cc1"
          maxLength={7}
          disabled={!canEdit}
          readOnly={!canEdit}
        />
      </label>
      <span className="field-hint">
        Formato hexadecimal de 3 o 6 dígitos; vacío deja el color por defecto.
      </span>

      {colorError && (
        <p className="dash-form-error" role="alert">
          {colorError}
        </p>
      )}
      {fileError && (
        <p className="dash-form-error" role="alert">
          {fileError}
        </p>
      )}
      {notice && (
        <p className="field-hint" role="status">
          {notice}
        </p>
      )}
      {mutation.isError && (
        <p className="dash-form-error" role="alert">
          {apiMessage(mutation.error)}
        </p>
      )}
      {saved && <p className="dash-form-ok">{saved}</p>}

      {canEdit ? (
        <div className="branding-actions">
          <button
            className="dash-lime"
            type="submit"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Guardando…' : 'Guardar identidad visual'}
          </button>
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={restoreDefault}
            disabled={mutation.isPending}
          >
            Restablecer marca por defecto
          </button>
        </div>
      ) : null}
    </form>
  );
}
