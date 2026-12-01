import { legalRoutes } from "@/config/legal-routes";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  createRegistration,
  getTournament,
  getTournamentProducts,
  stageParentalConsentForm,
  RegistrationRequestError,
} from "@/features/tournament/api/tournaments";
import type { AdditionalTournamentDocument, RegistrationCreate, RegistrationCreated, Tournament } from "@/features/tournament/api/tournaments";
import type { TournamentProduct } from "@/features/tournament/api/tournaments";
import { isMinorAtTournamentStart } from "@/features/tournament/utils/is-minor-at-tournament-start";
import { validateParentalConsentFormFile } from "@/features/tournament/utils/validate-parental-consent-form-file";
import { appCopy } from "@/utils/app-copy";
import type { AppCopyKey, AppLanguage } from "@/utils/app-copy";
import { RegistrationProgress } from "@/features/tournament/components/registration-progress";
import { TournamentDocumentButton } from "@/features/tournament/components/tournament-document-button";
import { TournamentDocuments } from "@/features/tournament/components/tournament-documents";
import { TagChoices } from "@/features/tournament/components/tournament-tags";
import { useTournamentTags } from "@/features/tournament/api/use-tournament-tags";
import { captureSessionScope } from "@/lib/session-scope";

type Props = {
  tournament: Tournament;
  user: User;
  additionalDocuments?: AdditionalTournamentDocument[];
  language?: AppLanguage;
  onRegistrationCreated?: (registration: RegistrationCreated) => void;
};

type Errors = Record<string, AppCopyKey>;

const requiredDeclarations = [
  ["accepts_rules", "rules", "Regulamento"],
  ["accepts_cancellation_policy", "cancellation_policy", "Política de cancelamento"],
  ["accepts_data_processing"],
  ["declares_truthful_information"],
  ["acknowledges_inherent_risks"],
  ["declares_has_required_equipment"],
  ["declares_physically_fit"],
] as const;

function readRegistration(
  form: HTMLFormElement,
  accountEmail: string | undefined,
  tournamentStartsAt: string,
  birthDateFallback: string,
  acceptanceToken: string,
  acceptanceLanguage: AppLanguage,
  selectedProduct: TournamentProduct | undefined,
): { payload: RegistrationCreate | null; errors: Errors; parentalConsentFormFile: File | null } {
  const data = new FormData(form);
  const value = (key: string) => String(data.get(key) ?? "").trim();
  const optional = (key: string) => value(key) || null;
  const errors: Errors = {};
  if (!selectedProduct || selectedProduct.price_id === null) errors.tournament_product_id = "Campo obrigatório.";
  const requiredText = [
    "full_name", "birth_date", "identity_document_number", "phone", "city", "country",
    "emergency_contact_name", "emergency_contact_phone",
  ];
  for (const key of requiredText) {
    if (key === "birth_date") continue;
    if (!value(key)) errors[key] = "Campo obrigatório.";
  }
  const birthDate = value("birth_date") || birthDateFallback.trim();
  if (!birthDate) errors.birth_date = "Campo obrigatório.";
  if (!accountEmail) errors.email = "Entre com uma conta que tenha e-mail.";

  const documentType = value("identity_document_type");
  if (documentType !== "cpf" && documentType !== "passport") {
    errors.identity_document_type = "Escolha o tipo de documento.";
  }
  const duration = optional("hema_experience_description");
  const year = value("hema_started_year");
  if (!duration && !year) errors.hema_experience_description = "Informe o tempo de prática ou o ano de início.";
  if (year && (!/^\d+$/.test(year) || Number(year) < 1 || !Number.isSafeInteger(Number(year)))) {
    errors.hema_started_year = "Informe um ano válido.";
  }
  const priorCount = value("previous_tournament_count");
  if (!/^\d+$/.test(priorCount) || !Number.isSafeInteger(Number(priorCount))) {
    errors.previous_tournament_count = "Informe zero ou um número inteiro positivo.";
  }

  const handedness = value("handedness");
  if (handedness && !["right", "left", "ambidextrous"].includes(handedness)) {
    errors.handedness = "Escolha uma opção válida.";
  }
  for (const [key] of requiredDeclarations) {
    if (data.get(key) !== "on") errors[key] = "Esta declaração é obrigatória.";
  }
  const needsParentalConsentForm = Boolean(birthDate) && isMinorAtTournamentStart(birthDate, tournamentStartsAt);
  let parentalConsentFormFile: File | null = null;
  if (needsParentalConsentForm) {
    const fileInput = form.elements.namedItem("parental_consent_form");
    const fileFromInput =
      fileInput instanceof HTMLInputElement && fileInput.files && fileInput.files.length > 0
        ? fileInput.files[0]
        : null;
    const fileFromFormData = data.get("parental_consent_form");
    const resolvedFile =
      fileFromInput && fileFromInput.size > 0
        ? fileFromInput
        : fileFromFormData instanceof File && fileFromFormData.size > 0
          ? fileFromFormData
          : null;
    if (!resolvedFile) {
      errors.parental_consent_form = "Envie o termo de responsabilidade assinado em PDF ou imagem (JPEG ou PNG).";
    } else {
      parentalConsentFormFile = resolvedFile;
    }
  }

  if (Object.keys(errors).length > 0) return { payload: null, errors, parentalConsentFormFile: null };

  return {
    errors,
    parentalConsentFormFile,
    payload: {
      acceptance_token: acceptanceToken,
      tournament_product_id: selectedProduct!.id,
      price_id: selectedProduct!.price_id!,
      acceptance_language: acceptanceLanguage,
      full_name: value("full_name"),
      social_name: optional("social_name"),
      birth_date: birthDate,
      identity_document_type: documentType as RegistrationCreate["identity_document_type"],
      identity_document_number: value("identity_document_number"),
      email: accountEmail!.trim(),
      phone: value("phone"),
      city: value("city"),
      state_or_province: optional("state_or_province"),
      country: value("country"),
      school_or_team_name: optional("school_or_team_name"),
      instructor_name: optional("instructor_name"),
      hema_experience_description: duration,
      hema_started_year: year ? Number(year) : null,
      previous_tournament_count: Number(priorCount),
      hema_ratings_reference: optional("hema_ratings_reference"),
      handedness: (handedness || null) as RegistrationCreate["handedness"],
      category_or_eligibility_note: optional("category_or_eligibility_note"),
      emergency_contact_name: value("emergency_contact_name"),
      emergency_contact_phone: value("emergency_contact_phone"),
      declares_truthful_information: true,
      declares_has_required_equipment: true,
      declares_physically_fit: true,
      accepts_rules: true,
      accepts_data_processing: true,
      acknowledges_inherent_risks: true,
      accepts_cancellation_policy: true,
    },
  };
}

function messageForRequest(error: unknown): AppCopyKey {
  if (error instanceof RegistrationRequestError) {
    if (error.status === 401) return "Sua sessão expirou. Saia e entre novamente antes de enviar.";
    if (error.status === 413) {
      return "O servidor recusou o termo por tamanho. Use um arquivo de até 10 MB.";
    }
    if (error.status === 415) {
      return "O servidor recusou o termo de responsabilidade. Envie PDF, JPEG ou PNG de até 10 MB.";
    }
    if (error.status === 400) {
      if (error.detail === "Registration is closed") return "As inscrições estão encerradas. Nenhum dado foi enviado.";
      if (error.detail === "Registration email must match account email") return "O e-mail da inscrição precisa corresponder ao da sua conta.";
      return "Não foi possível aceitar a inscrição. Confira os dados e o período de inscrição.";
    }
    if (error.status === 409) {
      return error.detail === "Registration already exists"
        ? "Já existe uma inscrição ativa para esta conta, e-mail ou documento neste torneio."
        : "Não foi possível criar a inscrição por conflito. Tente novamente mais tarde.";
    }
    if (error.status === 422) return "O servidor recusou um ou mais campos ou declarações. Revise o formulário.";
  }
  return "Não foi possível enviar a inscrição agora. Tente novamente mais tarde.";
}

function Field({ name, label, errors, language, type = "text", required = false, placeholder, min }: {
  name: string;
  label: string;
  errors: Errors;
  language: AppLanguage;
  type?: string;
  required?: boolean;
  placeholder?: string;
  min?: string;
}) {
  const error = errors[name];
  return (
    <div className="registration-field">
      <label htmlFor={name}>{label}{required && " *"}</label>
      <input
        id={name} name={name} type={type} required={required} placeholder={placeholder} min={min}
        aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : undefined}
      />
      {error && <span id={`${name}-error`} className="registration-field-error">{appCopy(language, error)}</span>}
    </div>
  );
}

function Success({ result, tournament, language }: { result: RegistrationCreated; tournament: Tournament; language: AppLanguage }) {
  const t = (key: AppCopyKey) => appCopy(language, key);
  const statusText = result.registration_status === "awaiting_payment" ? t("Aguardando pagamento") : result.registration_status;
  return (
    <section className="registration-card registration-success" aria-labelledby="registration-success-title" role="status">
      <p className="registration-eyebrow">{t("Inscrição recebida")}</p>
      <h2 id="registration-success-title">{t("Guarde seu número de inscrição")}</h2>
      <strong className="registration-number">{result.registration_number}</strong>
      <dl className="registration-success-facts">
        <div><dt>{t("Torneio")}</dt><dd>{tournament.name}</dd></div>
        {result.product_name && <div><dt>{language === "en" ? "Registration type" : "Tipo de inscrição"}</dt><dd>{result.product_name}</dd></div>}
        <div><dt>{t("Participante")}</dt><dd>{result.full_name}</dd></div>
        <div><dt>{t("E-mail")}</dt><dd>{result.email}</dd></div>
        <div><dt>{t("Situação")}</dt><dd>{statusText}</dd></div>
      </dl>
      {result.product_description && <p>{result.product_description}</p>}
      {result.registration_status === "awaiting_payment" && (
        <p>{t("Próximo passo: acompanhe as instruções de pagamento do torneio. Sua vaga ainda não está confirmada nem reservada.")}</p>
      )}
    </section>
  );
}

export default function TournamentRegistrationForm({
  tournament: initialTournament,
  user,
  additionalDocuments,
  language = "pt",
  onRegistrationCreated,
}: Props) {
  const t = (key: AppCopyKey) => appCopy(language, key);
  const [tournament, setTournament] = useState(initialTournament);
  const acceptanceContent = tournament.acceptance_content[language];
  const [errors, setErrors] = useState<Errors>({});
  const [requestError, setRequestError] = useState<AppCopyKey | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<RegistrationCreated | null>(null);
  const [birthDateForDisplay, setBirthDateForDisplay] = useState("");
  const [products, setProducts] = useState<TournamentProduct[]>([]);
  const [productsState, setProductsState] = useState<"loading" | "ready" | "error">("loading");
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const tags = useTournamentTags({ userId: user.id, tournamentId: tournament.id });
  const requestPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setProductsState("loading");
    getTournamentProducts(tournament.id, user.id, controller.signal)
      .then(options => { setProducts(options); setProductsState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setProductsState("error"); });
    return () => controller.abort();
  }, [tournament.id, user.id]);

  const refreshProducts = async () => {
    setProductsState("loading");
    try {
      const options = await getTournamentProducts(tournament.id, user.id);
      setProducts(options);
      setProductsState("ready");
    } catch {
      setProducts([]);
      setProductsState("error");
    }
  };

  const showParentalConsentFormField = Boolean(birthDateForDisplay)
    && isMinorAtTournamentStart(birthDateForDisplay, tournament.starts_at);

  const refreshPolicies = async (form: HTMLFormElement) => {
    const refreshed = await getTournament(tournament.id, user.id);
    setTournament(refreshed);
    form.querySelectorAll<HTMLInputElement>('.registration-declarations input').forEach(input => { input.checked = false; });
    setRequestError("Os termos mudaram. Leia o conteúdo atualizado e confirme suas escolhas novamente.");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (requestPending.current) return;
    const form = event.currentTarget;
    const { payload, errors: nextErrors, parentalConsentFormFile } = readRegistration(
      event.currentTarget,
      user.email,
      tournament.starts_at,
      birthDateForDisplay,
      tournament.acceptance_tokens[language],
      language,
      products.find(product => product.id === selectedProductId),
    );
    setErrors(nextErrors);
    setRequestError(null);
    if (!payload || !tags.data) return;

    const scope = captureSessionScope();
    if (parentalConsentFormFile) {
      const clientFileError = await validateParentalConsentFormFile(parentalConsentFormFile);
      if (!scope.isCurrent()) return;
      if (clientFileError) {
        setErrors(previous => ({ ...previous, parental_consent_form: clientFileError }));
        return;
      }
    }

    requestPending.current = true;
    setPending(true);
    try {
      let registrationPayload = { ...payload, tag_ids: selectedTags };
      if (parentalConsentFormFile) {
        const storageKey = await stageParentalConsentForm(tournament.id, user.id, parentalConsentFormFile);
        scope.throwIfChanged();
        registrationPayload = {
          ...registrationPayload,
          parental_consent_form_storage_key: storageKey,
          parental_consent_form_original_file_name: parentalConsentFormFile.name,
        };
      }
      const created = await createRegistration(tournament.id, user.id, registrationPayload);
      scope.throwIfChanged();
      if (onRegistrationCreated) {
        onRegistrationCreated(created);
      } else {
        setResult(created);
      }
    } catch (error) {
      if (!scope.isCurrent()) return;
      if (error instanceof RegistrationRequestError && error.status === 400 && error.detail === "Registration option is unavailable") {
        setSelectedProductId(null);
        setProducts([]);
        setRequestError("As opções de inscrição mudaram. Confira os valores atualizados e escolha novamente.");
        await refreshProducts();
      } else if (error instanceof RegistrationRequestError && error.status === 409 && error.detail === "Registration terms changed; refresh before accepting") {
        try {
          await refreshPolicies(form);
        } catch {
          setRequestError("Não foi possível atualizar os termos. Tente enviar novamente para atualizar.");
        }
      } else if (error instanceof Error && error.message.startsWith("presigned-upload-")) {
        setRequestError("Não foi possível enviar o termo de responsabilidade. Tente novamente.");
      } else if (error instanceof Error && error.message.startsWith("http-")) {
        setRequestError("Não foi possível enviar o termo de responsabilidade. Tente novamente.");
      } else {
        setRequestError(messageForRequest(error));
      }
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  };

  if (result) return <Success result={result} tournament={tournament} language={language} />;

  return (
    <form className="registration-form" aria-label={t("Formulário de inscrição")} onSubmit={submit} noValidate>
      <RegistrationProgress current={1} language={language} />
      {Object.keys(errors).length > 0 && <p className="registration-error-summary" role="alert">{t("Revise os campos indicados antes de enviar.")}</p>}
      {requestError && <p className="registration-error-summary" role="alert">{t(requestError)}</p>}

      <fieldset className="registration-fieldset" disabled={pending}>
        <section className="registration-card registration-section" aria-labelledby="registration-option-title">
          <h2 id="registration-option-title">{language === "en" ? "Registration type" : "Tipo de inscrição"}</h2>
          {productsState === "loading" && <p role="status">{language === "en" ? "Loading options…" : "Carregando opções…"}</p>}
          {productsState === "error" && <p role="alert">{language === "en" ? "Could not load options." : "Não foi possível carregar as opções."} <button type="button" onClick={() => void refreshProducts()}>{language === "en" ? "Try again" : "Tentar novamente"}</button></p>}
          {productsState === "ready" && products.length === 0 && <p>{language === "en" ? "No registration types are available yet." : "Nenhum tipo de inscrição está disponível ainda."}</p>}
          {products.some(product => product.id === selectedProductId && product.consumes_capacity && product.capacity_full) && <p className="registration-notice" role="status">{language === "en" ? "Competitor seats are full. Payment approval will place this registration on the waitlist unless a seat becomes available." : "As vagas de competidores estão esgotadas. A aprovação do pagamento colocará esta inscrição na lista de espera, salvo se surgir uma vaga."}</p>}
          {products.map(product => <label key={product.id} className="registration-option">
            <input type="radio" name="tournament_product_id" value={product.id} checked={selectedProductId === product.id} disabled={product.price_id === null} onChange={() => setSelectedProductId(product.id)} />
            <span><strong>{product.name}</strong><br />{product.description}<br />{product.amount === null ? (language === "en" ? "Price not yet available" : "Valor ainda não disponível") : new Intl.NumberFormat(language === "en" ? "en-US" : "pt-BR", { style: "currency", currency: product.currency ?? "BRL" }).format(Number(product.amount))}</span>
          </label>)}
          {errors.tournament_product_id && <p role="alert">{language === "en" ? "Select an available registration type." : "Selecione um tipo de inscrição disponível."}</p>}
        </section>
        <section className="registration-card registration-section" aria-labelledby="registration-personal-title">
          <h2 id="registration-personal-title"><span>01</span> {t("Dados pessoais")}</h2>
          <div className="registration-grid">
            <Field name="full_name" label={t("Nome completo")} errors={errors} language={language} required />
            <Field name="social_name" label={t("Nome social (opcional)")} errors={errors} language={language} />
            <div className="registration-field">
              <label htmlFor="email">{t("E-mail da conta")} *</label>
              <input id="email" name="email" type="email" value={user.email ?? ""} readOnly aria-invalid={Boolean(errors.email)} />
              {errors.email && <span className="registration-field-error">{t(errors.email)}</span>}
            </div>
            <Field name="phone" label={t("Telefone")} errors={errors} language={language} type="tel" required />
            <div className="registration-field">
              <label htmlFor="identity_document_type">{t("Documento")} *</label>
              <select id="identity_document_type" name="identity_document_type" required aria-invalid={Boolean(errors.identity_document_type)}>
                <option value="">{t("Selecione")}</option><option value="cpf">CPF</option><option value="passport">{t("Passaporte")}</option>
              </select>
              {errors.identity_document_type && <span className="registration-field-error">{t(errors.identity_document_type)}</span>}
            </div>
            <Field name="identity_document_number" label={t("Número do documento")} errors={errors} language={language} required />
            <div className="registration-field">
              <label htmlFor="birth_date">{t("Data de nascimento")} *</label>
              <input
                id="birth_date"
                name="birth_date"
                type="date"
                required
                value={birthDateForDisplay}
                onChange={(event) => setBirthDateForDisplay(event.target.value)}
                aria-invalid={Boolean(errors.birth_date)}
                aria-describedby={errors.birth_date ? "birth_date-error" : undefined}
              />
              {errors.birth_date && (
                <span id="birth_date-error" className="registration-field-error">{t(errors.birth_date)}</span>
              )}
            </div>
            <Field name="country" label={t("País")} errors={errors} language={language} required />
            <Field name="city" label={t("Cidade")} errors={errors} language={language} required />
            <Field name="state_or_province" label={t("Estado / província (opcional)")} errors={errors} language={language} />
          </div>
          <p className="registration-help">{t("O e-mail da inscrição deve corresponder ao da sua conta.")}</p>
        </section>

        <section className="registration-card registration-section" aria-labelledby="registration-sport-title">
          <h2 id="registration-sport-title"><span>02</span> {t("Sua experiência")}</h2>
          <div className="registration-grid">
            <Field name="hema_experience_description" label={t("Tempo de prática em HEMA")} errors={errors} language={language} placeholder={t("Ex.: 2 anos")} />
            <Field name="hema_started_year" label={t("Ano de início em HEMA")} errors={errors} language={language} type="number" min="1" />
            <p className="registration-help registration-grid-wide">{t("Informe o tempo de prática, o ano de início ou ambos.")}</p>
            <Field name="previous_tournament_count" label={t("Torneios anteriores")} errors={errors} language={language} type="number" min="0" required placeholder={t("0 se nunca participou")} />
            <Field name="school_or_team_name" label={t("Escola / equipe (opcional)")} errors={errors} language={language} />
            <Field name="instructor_name" label={t("Instrutor responsável (opcional)")} errors={errors} language={language} />
            <Field name="hema_ratings_reference" label={t("Referência HEMA Ratings (opcional)")} errors={errors} language={language} />
            <div className="registration-field">
              <label htmlFor="handedness">{t("Lateralidade (opcional)")}</label>
              <select id="handedness" name="handedness" aria-invalid={Boolean(errors.handedness)}>
                <option value="">{t("Não informada")}</option><option value="right">{t("Destra")}</option><option value="left">{t("Canhota")}</option><option value="ambidextrous">{t("Ambidestra")}</option>
              </select>
              {errors.handedness && <span className="registration-field-error">{t(errors.handedness)}</span>}
            </div>
            <div className="registration-field registration-grid-wide">
              <label htmlFor="category_or_eligibility_note">{t("Categoria / caso especial (opcional)")}</label>
              <textarea id="category_or_eligibility_note" name="category_or_eligibility_note" rows={3} />
              <span className="registration-help">{t("A equipe confirma a elegibilidade conforme o regulamento.")}</span>
            </div>
          </div>
          {(!tags.data || tags.data.length > 0) && <h3>{language === "en" ? "Your tags" : "Suas tags"}</h3>}
          {tags.isPending && <p role="status">{language === "en" ? "Loading tags..." : "Carregando tags..."}</p>}
          {tags.isError && <p role="alert">{language === "en" ? "Could not load tags." : "Não foi possível carregar as tags."} <button type="button" onClick={() => void tags.refetch()}>{language === "en" ? "Try again" : "Tentar novamente"}</button></p>}
          {Boolean(tags.data?.length) && <><TagChoices tags={tags.data!} selected={selectedTags} onChange={setSelectedTags} language={language} /><p>{language === "en" ? "You can change your selection until registration closes. Staff will check eligibility at the event." : "Você pode alterar sua seleção até o encerramento das inscrições. A equipe verificará a elegibilidade no evento."}</p></>}
        </section>

        <TournamentDocuments policies={acceptanceContent.policies} tournamentId={tournament.id}
          additionalDocuments={additionalDocuments} userId={user.id} language={language} />

        <section className="registration-card registration-section" aria-labelledby="registration-safety-title">
          <h2 id="registration-safety-title"><span>03</span> {t("Segurança e participação")}</h2>
          <div className="registration-grid">
            <Field name="emergency_contact_name" label={t("Contato de emergência")} errors={errors} language={language} required />
            <Field name="emergency_contact_phone" label={t("Telefone de emergência")} errors={errors} language={language} type="tel" required />
          </div>
          {showParentalConsentFormField && (
            <div className="registration-minor-panel">
              <p className="registration-help registration-grid-wide">{t("Participação de menor de idade")}</p>
              <p className="registration-help registration-grid-wide">
                {t("Envie o termo assinado pelo responsável. No evento, você deverá estar acompanhado e ambos apresentarão documentos para conferência.")}
              </p>
              <p className="registration-help registration-grid-wide">
                {t("O termo informa se a categoria terá transmissão e quem poderá consultar seu nome e seus resultados.")}
              </p>
              <p className="registration-help registration-grid-wide">
                {t("A idade no dia do torneio orienta este campo. O servidor confirma se o envio é obrigatório.")}
              </p>
              <div className="registration-field registration-grid-wide">
                <label htmlFor="parental_consent_form">{t("Termo de responsabilidade assinado")} *</label>
                <input
                  id="parental_consent_form"
                  name="parental_consent_form"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
                  aria-invalid={Boolean(errors.parental_consent_form)}
                  aria-describedby={errors.parental_consent_form ? "parental_consent_form-error" : undefined}
                />
                {errors.parental_consent_form && (
                  <span id="parental_consent_form-error" className="registration-field-error">{t(errors.parental_consent_form)}</span>
                )}
              </div>
            </div>
          )}
          {tournament.equipment_requirements && (
            <div className="registration-documents">
              <details>
                <summary>{t("Consultar")} {t("Equipamento obrigatório").toLowerCase()}</summary>
                <p>{tournament.equipment_requirements}</p>
              </details>
            </div>
          )}
          <p className="registration-help">{t("Suas declarações e aceites são registrados com sua inscrição.")}</p>
          <div className="registration-declarations">
            {requiredDeclarations.map(([name, purpose, policyName]) => {
              const file = purpose && acceptanceContent.policies[purpose].document;
              const inputId = `registration-${name}`;
              return (
                <div key={name}>
                  <div className="registration-choice">
                    <input id={inputId} type="checkbox" name={name} aria-invalid={Boolean(errors[name])} />
                    <span>
                      <label htmlFor={inputId}>{acceptanceContent.declarations[name]} *</label>
                      {file && purpose && policyName && (
                        <> <TournamentDocumentButton key={file.version_id} label={t(policyName)} className="registration-policy-inline"
                          tournamentId={tournament.id} purpose={purpose} versionId={file.version_id} userId={user.id} language={language}>
                          {t(policyName)} <span aria-hidden="true">↗</span>
                        </TournamentDocumentButton></>
                      )}
                      {name === "accepts_data_processing" && (
                        <> <a className="registration-policy-inline" href={legalRoutes.privacy} target="_blank" rel="noopener noreferrer"
                          aria-label={`${t("Política de Privacidade")} ${t("(abre em outra aba)")}`}>
                          {t("Política de Privacidade")} <span aria-hidden="true">↗</span>
                        </a></>
                      )}
                    </span>
                  </div>
                  {errors[name] && <span className="registration-field-error">{t(errors[name])}</span>}
                </div>
              );
            })}
          </div>
        </section>

        <div className="registration-submit-row">
          <button className="registration-submit" type="submit" disabled={pending || !tags.data}>{t(pending ? "Enviando inscrição..." : "Enviar minha inscrição")}</button>
          <p>{t("Ao enviar, você ainda não terá uma vaga confirmada ou reservada.")}</p>
        </div>
      </fieldset>
    </form>
  );
}
