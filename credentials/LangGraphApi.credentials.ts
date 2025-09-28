import { ICredentialDataDecryptedObject } from "n8n-workflow";

export class LangGraphAPI {
    name = "langGraphAPI";
    displayName = "LangGraph API";
    documentationUrl = 'https://langchain-ai.github.io/langgraphjs/';
    properties = [
        {
        displayName: 'OpenAI API Key',
        name: 'openaiApiKey',
        type: 'string',
        default: '',
        required: true,
        },
        {
        displayName: 'Tavily API Key',
        name: 'tavilyApiKey',
        type: 'string',
        default: '',
        },
    ];

    async authenticate(credentials: ICredentialDataDecryptedObject, requestOptions: any) {
        // Add auth headers if needed; for LangGraph, handle in node logic
        return requestOptions;
    }
}