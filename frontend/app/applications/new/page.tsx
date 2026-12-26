'use client';

import { useRouter } from 'next/navigation';
import { ApplicationForm } from '@/components/ApplicationForm';
import { ApiError, api } from '@/lib/api';

export default function NewApplication() {
  const router = useRouter();
  return (
    <>
      <h1>Nova candidatura</h1>
      <ApplicationForm
        showStatus
        submitLabel="Registrar"
        onSubmit={async (input) => {
          try {
            const app = await api.create(input);
            router.push(`/applications/${app.id}`);
          } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
              const id = (err.body as { existing_id: number }).existing_id;
              if (confirm('Você já registrou essa vaga. Abrir a candidatura existente?')) router.push(`/applications/${id}`);
              return;
            }
            throw err;
          }
        }}
      />
    </>
  );
}
