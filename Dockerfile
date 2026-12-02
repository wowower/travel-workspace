FROM node:24-alpine
WORKDIR /app
COPY app.mjs cloud-agent.mjs credits.mjs index.html planner.md ./
USER node
ENV TRAVEL_APP_HOST=0.0.0.0
EXPOSE 17642
CMD ["node", "app.mjs", "--no-open"]
