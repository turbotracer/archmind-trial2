FROM node:22-alpine
RUN apk add --no-cache chromium
WORKDIR /workspace
COPY backend/package*.json ./backend/
RUN cd backend && npm install
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm install
COPY backend ./backend
COPY frontend ./frontend
CMD ["sh", "-c", "mkdir -p /archmind-qa/reports && cd backend && npm test -- --test-reporter=junit --test-reporter-destination=/archmind-qa/reports/backend.xml && cd ../frontend && npm test -- --test-reporter=junit --test-reporter-destination=/archmind-qa/reports/frontend.xml && npm run build"]
