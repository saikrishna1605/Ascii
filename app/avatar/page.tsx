'use client';

import type { PutBlobResult } from '@vercel/blob';
import { useState, useRef } from 'react';

type AvatarUploadResult = PutBlobResult & { viewToken: string };

export default function AvatarUploadPage() {
  const inputFileRef = useRef<HTMLInputElement>(null);
  const [blob, setBlob] = useState<AvatarUploadResult | null>(null);
  return (
    <>
      <h1>Upload Your Avatar</h1>

      <form
        onSubmit={async (event) => {
          event.preventDefault();

          if (!inputFileRef.current?.files) {
            throw new Error('No file selected');
          }

          const file = inputFileRef.current.files[0];

          const response = await fetch(
            `/api/avatar/upload?filename=${encodeURIComponent(file.name)}`,
            {
              method: 'POST',
              body: file,
            },
          );

          if (!response.ok) {
            throw new Error('Upload failed');
          }

          const newBlob = (await response.json()) as AvatarUploadResult;

          setBlob(newBlob);
        }}
      >
        <input
          name="file"
          ref={inputFileRef}
          type="file"
          accept="image/jpeg, image/png, image/webp"
          required
        />
        <button type="submit">Upload</button>
      </form>
      {blob && (
        <div>
          <a
            href={`/api/avatar/view?pathname=${encodeURIComponent(blob.pathname)}&token=${encodeURIComponent(blob.viewToken)}`}
          >
            View file
          </a>
        </div>
      )}
    </>
  );
}