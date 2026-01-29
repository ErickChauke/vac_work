import swaggerAutogen from 'swagger-autogen';

const doc = {
  info: {
    title: 'SMS API',
    description: 'Auto-generated API documentation for Procurers and Packers',
  },
  host: 'localhost:3000',
  schemes: ['http'],
  securityDefinitions: {
    bearerAuth: {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    },
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
};

const outputFile = './swagger_output.json';

// Allows the tool to see 'app.use("/api/procurer", ...)' and generate correct URLs
const endpointsFiles = ['./src/index.ts'];

// Disable auto-detection of headers to prevent authorization from being added as a parameter
const options = {
  openapi: '3.0.0',
  autoHeaders: false,
};

swaggerAutogen(options)(outputFile, endpointsFiles, doc);
