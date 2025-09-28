import { IExecuteFunctions} from "n8n-workflow";
import { INodeExecutionData, INodeType, INodeTypeDescription } from "n8n-workflow";
import { NodeConnectionTypes } from "n8n-workflow";
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage } from "@langchain/core/messages";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { MemorySaver } from "@langchain/langgraph/dist/web";
import { DynamicTool } from "@langchain/core/tools";

export class LangGraph implements INodeType {
    description: INodeTypeDescription = {
        displayName: "LangGraph Agent",
        name: 'langGraph',
        icon: 'fa:brain',
        group: ['input', 'transform'],
        version: 1,
        subtitle: '={{$parameter["query"]}}',
        description: 'Run a LangGraph.js ReAct agent for queries',
        defaults: {
        name: 'LangGraph Agent',
        },
        inputs: [NodeConnectionTypes.Main, NodeConnectionTypes.AiAgent, NodeConnectionTypes.AiTool],
        outputs: [NodeConnectionTypes.Main],
        credentials: [
            {
                name: 'langGraphApi',
                required: true,
            },
        ],
        properties: [
            {
                displayName: 'Query',
                name: 'query',
                type: 'string',
                default: '',
                required: true,
                description: 'The query to process with the LangGraph agent',
            },
            // TODO: Add more properties
        ]
    };

    async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
        const items = this.getInputData();
        const returnData: INodeExecutionData[] = [];

        for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
            const query = this.getNodeParameter('query', itemIndex) as string;
            const credentials = await this.getCredentials('langGraphApi') ?? {};

            // Set up LLM
            const llm = new ChatOpenAI({
                apiKey: credentials.openaiApiKey as string || process.env.OPENAI_API_KEY,
                model: 'gpt-4o-mini',
                temperature: 0,
            });

            // Get connected tools dynamically
            const tools: DynamicTool[] = [];
            
            // Try to get AI Tool connections - using a simple approach
            // Check if we have any data on the AiTool input (assuming it's at index 2 based on inputs array)
            let aiToolConnections = null;
            try {
                // Try index 2 since inputs are [Main, AiAgent, AiTool]
                aiToolConnections = this.getInputSourceData(2);
            } catch (error) {
                // If index 2 doesn't work, try other indices or skip
                console.log('No AI Tool connections found');
            }
            
            if (aiToolConnections && Array.isArray(aiToolConnections)) {
                aiToolConnections.forEach((toolData, i) => {
                    if (toolData?.json) {
                        // Extract tool information from the connected node
                        const toolName = toolData.json.name as string || `tool_${i}`;
                        const toolDescription = toolData.json.description as string || 'Custom n8n tool';
                        
                        // Create a DynamicTool
                        const tool = new DynamicTool({
                            name: toolName,
                            description: toolDescription,
                            func: async (input: string) => {
                                try {
                                    // For now, return the input as we can't easily execute other nodes
                                    // In a real implementation, you'd need to handle tool execution differently
                                    return `Tool ${toolName} processed: ${input}`;
                                } catch (error) {
                                    return `Error executing tool ${toolName}: ${error instanceof Error ? error.message : String(error)}`;
                                }
                            },
                        });
                        tools.push(tool);
                    }
                });
            }

            // If no tools connected, add a simple echo tool
            if (tools.length === 0) {
                tools.push(new DynamicTool({
                    name: "echo",
                    description: "Echoes back the input text",
                    func: async (input: string) => `Echo: ${input}`,
                }));
            }

            try {
                const checkpointer = new MemorySaver();
                const agent = createReactAgent({ llm, tools, checkpointer });

                // Invoke the agent
                const result = await agent.invoke(
                    { messages: [new HumanMessage(query)] },
                    { configurable: { thread_id: `agent-thread-${itemIndex}` } }
                );

                // Extract the final response
                const finalMessage = result.messages[result.messages.length - 1].content;

                returnData.push({
                    json: {
                        result: finalMessage,
                        fullResponse: result,
                        toolsUsed: tools.map(t => t.name),
                    },
                    pairedItem: { item: itemIndex },
                });
            } catch (error) {
                // Handle agent execution errors
                returnData.push({
                    json: {
                        error: error instanceof Error ? error.message : String(error),
                        result: null,
                        fullResponse: null,
                    },
                    pairedItem: { item: itemIndex },
                });
            }
        }

        return [returnData];
    }
}