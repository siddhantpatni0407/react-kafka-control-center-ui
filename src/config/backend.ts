/** Reference to the backend project this UI manages. */
export const BACKEND = {
  name: 'spring-boot-kafka-control-center-service',
  /** Folder next to this project. */
  folder: '../spring-boot-kafka-control-center-service',
  modules: [
    { name: 'kafka-producer-service', role: 'Publishing and Kafka administration API', service: 'producer' as const },
    { name: 'kafka-consumer-service', role: 'Event storage, orders and listener control API', service: 'consumer' as const },
  ],
  startCommand: 'docker compose up --build -d',
}
