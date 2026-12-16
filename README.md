This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Split-bill receipt OCR

Receipt scanning uses the PaddleOCR PP-OCRv6 small multilingual model on a private service alongside the API. Receipt images are sent only to the application's API/OCR service and are removed after processing; the model weights are downloaded on the first OCR-service start.

### Docker Compose deployment

The Compose stack runs PaddleOCR as a private `ocr` service and configures the API to call `http://ocr:8001/ocr`. Set a long random `PADDLE_OCR_API_KEY` in `apps/api/.env`; Compose passes that same key to the API and OCR service. Port 8001 is not published publicly.

Deploy or update the stack from the repository root:

```bash
sudo docker compose up -d --build
sudo docker compose ps
sudo docker compose logs --tail=100 ocr
```

On first startup, OCR downloads model weights; wait for the `ocr` service health check to pass before scanning receipts.

### Local development

Install Python 3.9 or later and prepare the OCR environment from the repository root:

```powershell
python -m venv .\apps\api\.venv-ocr
.\apps\api\.venv-ocr\Scripts\python.exe -m pip install -r .\apps\api\ocr\requirements.txt
```

Set `PADDLE_OCR_URL` and a long random `PADDLE_OCR_API_KEY` in `apps\api\.env` (the same key is used by both services). Start the OCR service in a separate terminal:

```powershell
.\apps\api\.venv-ocr\Scripts\python.exe -m uvicorn server:app --app-dir .\apps\api\ocr --env-file .\apps\api\.env --host 127.0.0.1 --port 8001
```

Then start the API and web app as usual. On first startup, PaddleOCR downloads its multilingual model weights; this may take a few minutes.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
