FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js index.html ./
COPY src ./src
COPY test ./test
EXPOSE 5173
CMD ["npm", "start"]
