'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel, FieldError, FieldDescription } from '@/components/ui/field'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog'
import { uploadComplaintDocumentAction } from '@/lib/actions/complaints'

export function UploadComplaintDialog({ trigger }: { trigger: React.ReactElement }) {
  const [state, formAction, pending] = useActionState(uploadComplaintDocumentAction, undefined)

  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import Complaint Form</DialogTitle>
          <DialogDescription>A photo of the completed repair/complaint form. AI will try to read it automatically.</DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="file">Photo</FieldLabel>
              <input
                id="file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                required
                className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none file:mr-2 file:rounded-sm file:border-0 file:bg-secondary file:px-2 file:py-1"
              />
              <FieldDescription>JPEG, PNG, or WEBP, up to 15 MB.</FieldDescription>
            </Field>
            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Uploading…' : 'Upload & Extract'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
