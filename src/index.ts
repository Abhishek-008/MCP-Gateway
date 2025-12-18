import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import { prepareTool } from './provisioner.js';
import { MCPExecutor } from './executor.js';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

// The Endpoint
app.post('/api/execute', async (req, res): Promise<any> => {
    // Note: We changed 'prompt' to 'toolName' and 'args' to match real execution
    const { toolId, toolName, arguments: args } = req.body;

    if (!toolId || !toolName) {
        return res.status(400).json({ error: 'Missing toolId or toolName' });
    }

    try {
        console.log(`[Gateway] Received request for ${toolId}`);

        const { data: tool } = await supabase
            .from('tools')
            .select('*')
            .eq('id', toolId)
            .single();

        if (!tool || !tool.bundle_path) return res.status(404).json({ error: 'Tool not found or not built' });

        // 1. Provision
        const toolDir = await prepareTool(toolId, tool.bundle_path);

        // 2. Execute
        console.log(`[Gateway] Executing ${toolName} in ${toolDir}`);
        const executor = new MCPExecutor(toolDir, tool.start_command);

        // For the Airbnb tool, a common tool name might be "search_listings"
        // If you don't know the tool name, check your Database 'manifest' column!
        const result = await executor.executeTool(toolName, args || {});

        return res.json({ success: true, result });

    } catch (err: any) {
        console.error('[Gateway Error]', err);
        return res.status(500).json({ error: err.message });
    }
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, () => console.log(`Gateway listening on port ${PORT}`));