FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY --chown=node:node src ./src
COPY --chown=node:node test ./test
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm", "start"]
