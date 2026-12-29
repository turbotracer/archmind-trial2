FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY database.js index.js migrate.js server.js scientific.js ./
COPY sql ./sql
COPY test ./test
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
