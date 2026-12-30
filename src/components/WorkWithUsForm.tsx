"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { Heading } from "@/components/Heading";
import { cn } from "@/lib/cn";
import {
  LOCATIONS,
  hrWhatsappUrl,
  workWithUsMessage,
} from "@/lib/whatsapp";

type WorkWithUsFormProps = {
  className?: string;
};

export function WorkWithUsForm({ className }: WorkWithUsFormProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [branch, setBranch] = useState(LOCATIONS[0]?.name ?? "");
  const [role, setRole] = useState("");
  const [notes, setNotes] = useState("");
  const [sent, setSent] = useState(false);

  function buildMessage() {
    return workWithUsMessage({ name, phone, branch, role, notes });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSent(true);
    window.open(
      hrWhatsappUrl(buildMessage(), branch),
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <section
      className={cn(
        "rounded-[24px] border border-brand-border bg-brand-surface p-6 md:p-8",
        className,
      )}
    >
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-accent">
        Reclutamiento
      </p>
      <Heading
        as="h2"
        text="Únete al equipo Autosell"
        highlight="Autosell"
        className="mt-2 text-2xl md:text-3xl"
      />
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-brand-muted md:text-base">
        ¿Buscas un empleo estable y buen ambiente de trabajo? Completa el
        formulario y te abriremos WhatsApp con un mensaje listo para RH.
      </p>
      <p className="mt-2 max-w-2xl rounded-xl border border-brand-border bg-brand-bg px-4 py-3 text-sm text-brand-muted">
        Cuando se abra el chat de WhatsApp, puedes{" "}
        <span className="font-semibold text-white">
          adjuntar tu video de presentación directamente
        </span>{" "}
        en el siguiente mensaje.
      </p>

      <form onSubmit={onSubmit} className="mt-6 grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="work-name" className="mb-1.5 block text-sm text-brand-muted">
            Nombre
          </label>
          <input
            id="work-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
            placeholder="Tu nombre completo"
            autoComplete="name"
          />
        </div>
        <div>
          <label htmlFor="work-phone" className="mb-1.5 block text-sm text-brand-muted">
            Teléfono
          </label>
          <input
            id="work-phone"
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="field"
            placeholder="614..."
            autoComplete="tel"
          />
        </div>
        <div>
          <label htmlFor="work-branch" className="mb-1.5 block text-sm text-brand-muted">
            Sucursal preferida
          </label>
          <select
            id="work-branch"
            required
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="field"
          >
            {LOCATIONS.map((loc) => (
              <option key={loc.id} value={loc.name}>
                {loc.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="work-role" className="mb-1.5 block text-sm text-brand-muted">
            Área / puesto
          </label>
          <input
            id="work-role"
            required
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="field"
            placeholder="Ventas, administración, taller…"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="work-notes" className="mb-1.5 block text-sm text-brand-muted">
            Notas o enlace a video
          </label>
          <textarea
            id="work-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field min-h-28 resize-y py-3"
            placeholder="Opcional: enlace a Drive/YouTube o notas breves"
          />
        </div>

        <div className="md:col-span-2 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit" variant="whatsapp" className="w-full sm:w-auto">
            <WhatsAppIcon className="h-4 w-4" />
            Enviar por WhatsApp
          </Button>
          {sent ? (
            <p className="text-sm text-brand-accent">
              Abrimos WhatsApp. Adjunta tu video de presentación en el siguiente
              mensaje.
            </p>
          ) : null}
        </div>
      </form>
    </section>
  );
}
